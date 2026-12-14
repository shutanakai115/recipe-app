import { and, eq, gte, isNull, lte } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { mealPlans, shoppingItems } from '~/db/schema'
import { addDays, isIsoDate, todayInJapan } from '~/lib/dates'
import { type PlanPatch, type SavePlanInput, type ValidPlan, parsePlanInput, parsePlanPatch } from '~/lib/plans'
import { dishIdByName, listPlans, upsertDish } from '../queries'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

const NOT_FOUND = '予定が見つかりません'

// 献立の予定。どれも Cookie の端末の家の予定だけを扱い、他の家の予定 id は「無い」と同じ 404 にする
export const planRoutes = new Hono<AppEnv>()
  .use(requireSession)
  // from〜to(両端を含む)の予定。作った予定も含む
  .get(
    '/',
    validator('query', (query) => {
      const today = todayInJapan()
      const from = isIsoDate(query.from) ? query.from : today
      const to = isIsoDate(query.to) ? query.to : addDays(from, 13)
      return { from, to }
    }),
    async (c) => {
      const { from, to } = c.req.valid('query')
      const plans = await listPlans(
        getDb(),
        c.var.auth.householdId,
        and(gte(mealPlans.plannedOn, from), lte(mealPlans.plannedOn, to)),
      )
      return c.json({ from, to, plans }, 200)
    },
  )
  .get('/:id', async (c) => {
    const [plan] = await listPlans(getDb(), c.var.auth.householdId, eq(mealPlans.id, c.req.param('id')))
    if (!plan) return fail(c, 404, NOT_FOUND)
    return c.json({ plan }, 200)
  })
  // 予定を置く。新しい料理名なら料理も作り(記録0件)、チェックした材料を買い物リストに足す
  .post('/', jsonBody<SavePlanInput, ValidPlan>(parsePlanInput), async (c) => {
    const input = c.req.valid('json')
    const { householdId } = c.var.auth
    const db = getDb()
    const planId = crypto.randomUUID()
    const now = Date.now()
    await db.batch([
      upsertDish(db, householdId, input),
      db.insert(mealPlans).values({
        id: planId,
        householdId,
        dishId: dishIdByName(householdId, input.name),
        plannedOn: input.plannedOn,
        note: input.note,
      }),
      ...(input.shopping.length > 0
        ? [
            db.insert(shoppingItems).values(
              input.shopping.map((text, i) => ({
                id: crypto.randomUUID(),
                householdId,
                text,
                mealPlanId: planId,
                // 材料の並びのまま出るよう、作った時刻を1msずつずらす
                createdAt: now + i,
                updatedAt: now,
              })),
            ),
          ]
        : []),
    ])
    return c.json({ ok: true as const, planId }, 200)
  })
  // 別の日へ動かす・メモを書き換える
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
  // 予定をやめる。?items=drop なら、この予定から足したまだ買っていない物も一緒に消す。
  // 残した物(と買った物)は meal_plan_id が空になり「その他」に移る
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
      // 予定を消すと meal_plan_id が空になるので、物は先に消す
      const deleted = dropItems
        ? (
            await db.batch([
              db
                .delete(shoppingItems)
                .where(
                  and(
                    eq(shoppingItems.householdId, householdId),
                    eq(shoppingItems.mealPlanId, id),
                    isNull(shoppingItems.checkedAt),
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
