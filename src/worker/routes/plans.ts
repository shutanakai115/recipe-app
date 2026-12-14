import { and, eq, gte, isNull, lte, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { dishes, mealPlans, shoppingItems } from '~/db/schema'
import { addDays, isIsoDate, todayInJapan } from '~/lib/dates'
import {
  type PlanPatch,
  SUGGEST_PLAN_GAP,
  type SavePlanInput,
  type ValidPlan,
  parsePlanInput,
  parsePlanPatch,
  suggestDishes,
} from '~/lib/plans'
import { dishIdByName, dishStats, ensureDish, householdServings, itemsOnlyFrom, listPlans } from '../queries'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

const NOT_FOUND = '予定が見つかりません'

// 献立の予定。どれも Cookie の端末の家の予定だけを扱い、他の家の予定 id は「無い」と同じ 404 にする
export const planRoutes = new Hono<AppEnv>()
  .use(requireSession)
  // 献立に追加するシートの中身。その日のおすすめと、全部の料理
  .get(
    '/choices',
    validator('query', (query) => ({ date: isIsoDate(query.date) ? query.date : todayInJapan() })),
    async (c) => {
      const { date } = c.req.valid('query')
      const { householdId } = c.var.auth
      const db = getDb()
      const [dishRows, nearby] = await Promise.all([
        db
          .select({
            id: dishes.id,
            name: dishes.name,
            referenceUrl: dishes.referenceUrl,
            count: dishStats.count,
            lastCookedOn: dishStats.lastCookedOn,
            avgRating: dishStats.avgRating,
            photoKey: dishStats.photoKey,
          })
          .from(dishes)
          .where(eq(dishes.householdId, householdId)),
        db
          .select({ dishId: mealPlans.dishId, plannedOn: mealPlans.plannedOn })
          .from(mealPlans)
          .where(
            and(
              eq(mealPlans.householdId, householdId),
              gte(mealPlans.plannedOn, addDays(date, -SUGGEST_PLAN_GAP)),
              lte(mealPlans.plannedOn, addDays(date, SUGGEST_PLAN_GAP)),
            ),
          ),
      ])
      // 名前順。名前なしは最後
      const all = [...dishRows].sort(
        (a, b) => Number(!a.name) - Number(!b.name) || a.name.localeCompare(b.name, 'ja'),
      )
      return c.json({ date, suggestions: suggestDishes(dishRows, nearby, date), dishes: all }, 200)
    },
  )
  .get('/:id', async (c) => {
    const [plan] = await listPlans(getDb(), c.var.auth.householdId, eq(mealPlans.id, c.req.param('id')))
    if (!plan) return fail(c, 404, NOT_FOUND)
    return c.json({ plan }, 200)
  })
  // 料理をその日の献立に追加する。新しい料理名なら料理も作る(記録0件)。人数を省くと家の外していないメンバーの数
  .post('/', jsonBody<SavePlanInput, ValidPlan>(parsePlanInput), async (c) => {
    const input = c.req.valid('json')
    const { householdId } = c.var.auth
    const db = getDb()
    const planId = crypto.randomUUID()
    const plan = {
      id: planId,
      householdId,
      plannedOn: input.plannedOn,
      servings: input.servings ?? householdServings(householdId),
    }
    if ('id' in input.dish) {
      const [dish] = await db
        .select({ id: dishes.id })
        .from(dishes)
        .where(and(eq(dishes.id, input.dish.id), eq(dishes.householdId, householdId)))
      if (!dish) return fail(c, 404, '料理が見つかりません')
      await db.insert(mealPlans).values({ ...plan, dishId: dish.id })
    } else {
      await db.batch([
        ensureDish(db, householdId, input.dish.name),
        db.insert(mealPlans).values({ ...plan, dishId: dishIdByName(householdId, input.dish.name) }),
      ])
    }
    return c.json({ ok: true as const, planId }, 200)
  })
  // 別の日へ動かす・人数を変える
  .patch('/:id', jsonBody<PlanPatch, PlanPatch>(parsePlanPatch), async (c) => {
    const patch = c.req.valid('json')
    const owned = and(eq(mealPlans.id, c.req.param('id')), eq(mealPlans.householdId, c.var.auth.householdId))
    const db = getDb()
    const updated =
      Object.keys(patch).length > 0
        ? await db.update(mealPlans).set(patch).where(owned).returning({ id: mealPlans.id })
        : await db.select({ id: mealPlans.id }).from(mealPlans).where(owned)
    if (updated.length === 0) return fail(c, 404, NOT_FOUND)
    return c.json({ ok: true as const }, 200)
  })
  // 予定をやめる。?items=drop なら、この予定の材料からだけ足したまだ買っていない物も一緒に消す。
  // いくつかの料理の材料を合計した物と買った物は残る(結び付きだけ消え、合計した物は残りの料理に付く)
  .delete(
    '/:id',
    validator('query', (query) => ({ items: query.items === 'drop' ? ('drop' as const) : ('keep' as const) })),
    async (c) => {
      const dropItems = c.req.valid('query').items === 'drop'
      const { householdId } = c.var.auth
      const id = c.req.param('id')
      const db = getDb()
      const deletePlan = db
        .delete(mealPlans)
        .where(and(eq(mealPlans.id, id), eq(mealPlans.householdId, householdId)))
        .returning({ id: mealPlans.id })
      // 予定を消すと結び付きも消えるので、物は先に消す
      const deleted = dropItems
        ? (
            await db.batch([
              db
                .delete(shoppingItems)
                .where(
                  and(
                    eq(shoppingItems.householdId, householdId),
                    isNull(shoppingItems.checkedAt),
                    sql`${shoppingItems.id} in ${itemsOnlyFrom(id)}`,
                  ),
                ),
              deletePlan,
            ])
          )[1]
        : await deletePlan
      if (deleted.length === 0) return fail(c, 404, NOT_FOUND)
      return c.json({ ok: true as const }, 200)
    },
  )
