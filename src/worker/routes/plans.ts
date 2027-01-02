import { and, eq, gte, isNull, lte, or } from 'drizzle-orm'
import { type Context, Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { dishes, mealPlans } from '~/db/schema'
import { addDays, isIsoDate } from '~/lib/dates'
import {
  type OutcomeRequest,
  type PlanPatch,
  SUGGEST_PLAN_GAP,
  type SavePlanInput,
  type ValidPlan,
  parseOutcomeInput,
  parsePlanInput,
  parsePlanPatch,
  suggestDishes,
} from '~/lib/plans'
import {
  dishIdByName,
  ensureDish,
  householdServings,
  keepBoughtShares,
  listDishSummaries,
  listPlans,
  listTags,
} from '../queries'
import { type AppEnv, fail, houseToday, jsonBody, requireSession } from '../session'

const NOT_FOUND = '予定が見つかりません'

const dateQuery = validator('query', (query, c: Context<AppEnv>) => ({ date: isIsoDate(query.date) ? query.date : houseToday(c) }))

export const planRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/choices', dateQuery, async (c) => {
    const { date } = c.req.valid('query')
    const { householdId } = c.var.auth
    const db = getDb()
    const [dishRows, nearby, tagList] = await Promise.all([
      listDishSummaries(db, householdId, houseToday(c)),
      db
        .select({ dishId: mealPlans.dishId, plannedOn: mealPlans.plannedOn })
        .from(mealPlans)
        .where(
          and(
            eq(mealPlans.householdId, householdId),
            gte(mealPlans.plannedOn, addDays(date, -SUGGEST_PLAN_GAP)),
            lte(mealPlans.plannedOn, addDays(date, SUGGEST_PLAN_GAP)),
            or(isNull(mealPlans.outcome), eq(mealPlans.outcome, 'cooked')),
          ),
        ),
      listTags(db, householdId),
    ])
    return c.json({ date, suggestions: suggestDishes(dishRows, nearby, date), dishes: dishRows, tags: tagList }, 200)
  })
  .get('/:id', async (c) => {
    const [plan] = await listPlans(getDb(), c.var.auth.householdId, eq(mealPlans.id, c.req.param('id')))
    if (!plan) return fail(c, 404, NOT_FOUND)
    return c.json({ plan }, 200)
  })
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
      meal: input.meal,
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
  .patch('/:id', jsonBody<PlanPatch, PlanPatch>(parsePlanPatch), async (c) => {
    const patch = c.req.valid('json')
    const { householdId } = c.var.auth
    const owned = and(eq(mealPlans.id, c.req.param('id')), eq(mealPlans.householdId, householdId))
    const db = getDb()
    const updated =
      Object.keys(patch).length > 0
        ? await db.update(mealPlans).set(patch).where(owned).returning({ id: mealPlans.id })
        : await db.select({ id: mealPlans.id }).from(mealPlans).where(owned)
    if (updated.length === 0) return fail(c, 404, NOT_FOUND)
    return c.json({ ok: true as const }, 200)
  })
  .post('/:id/outcome', jsonBody<OutcomeRequest, OutcomeRequest>(parseOutcomeInput), async (c) => {
    const input = c.req.valid('json')
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const db = getDb()
    const owned = and(eq(mealPlans.id, id), eq(mealPlans.householdId, householdId))
    const [plan] = await db.select({ outcome: mealPlans.outcome, cookLogId: mealPlans.cookLogId }).from(mealPlans).where(owned)
    if (!plan) return fail(c, 404, NOT_FOUND)
    if (input.outcome === null) {
      if (plan.cookLogId) return fail(c, 409, '記録のある予定は、記録を消すと戻ります')
      await db.update(mealPlans).set({ outcome: null }).where(and(owned, isNull(mealPlans.cookLogId)))
      return c.json({ ok: true as const }, 200)
    }
    if (plan.outcome !== null) return fail(c, 409, 'この予定にはもう状態が付いています')
    const keepBought = await keepBoughtShares(db, householdId, id)
    await db.batch([db.update(mealPlans).set({ outcome: 'skipped' }).where(and(owned, isNull(mealPlans.outcome))), ...keepBought])
    return c.json({ ok: true as const }, 200)
  })
  .delete('/:id', async (c) => {
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const db = getDb()
    const keepBought = await keepBoughtShares(db, householdId, id)
    const deletePlan = db
      .delete(mealPlans)
      .where(and(eq(mealPlans.id, id), eq(mealPlans.householdId, householdId)))
      .returning({ id: mealPlans.id })
    const [deleted] = await db.batch([deletePlan, ...keepBought])
    if (deleted.length === 0) return fail(c, 404, NOT_FOUND)
    return c.json({ ok: true as const }, 200)
  })
