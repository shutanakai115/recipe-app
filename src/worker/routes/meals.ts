import { and, eq, gte, inArray, isNull, lt } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { type Context, Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { cookLogCooks, cookLogs, dishes, logComments, logReactions, mealFinishes, mealPlans, meals, members } from '~/db/schema'
import { addDays, isIsoDate } from '~/lib/dates'
import { type Validation, parseDishName } from '~/lib/log-input'
import { type ReactionInput, type ValidReaction, parseReaction, reactionTagIds } from '~/lib/reactions'
import { type DishRef, type PlanFate, canFinishMeal, canStartMeal, coversPlans, mealsToAsk, mealsToFinish, planForDish } from '~/lib/meals'
import { type MealSlot, parseMealSlot } from '~/lib/meal-slots'
import { ASK_DAYS } from '~/lib/plans'
import {
  dishIdByName,
  ensureDish,
  keepBoughtShares,
  listLogs,
  listMeals,
  listPlans,
  ownsReactionTags,
} from '../queries'
import { cookForMeal } from '../chef'
import { type AppEnv, fail, houseToday, jsonBody, requireSession } from '../session'

const NOT_FOUND = '食事が見つかりません'
const CHANGED = '予定が変わりました。開き直してください'

export type StartMealRequest = {
  date: string
  meal: MealSlot
  plans: PlanFate[]
  added?: DishRef[]
  cooks?: string[]
}
type ValidStart = { date: string; meal: MealSlot; plans: PlanFate[]; added: DishRef[]; cooks: string[] }

export type CookedRequest = { date: string; meal: MealSlot; dish: DishRef }

export type AddDishesRequest = { added: DishRef[]; cooks?: string[] }

export type FinishMealRequest = { items: (ReactionInput & { logId: string })[] }
type ValidFinish = { items: (ValidReaction & { logId: string })[] }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const ids = (raw: unknown) =>
  Array.isArray(raw) ? [...new Set(raw.filter((v): v is string => typeof v === 'string' && v !== ''))] : []

function parseFate(raw: unknown): PlanFate | null {
  if (!isRecord(raw) || typeof raw.planId !== 'string' || !raw.planId) return null
  if (raw.fate === 'cooked' || raw.fate === 'stop') return { planId: raw.planId, fate: raw.fate }
  if (raw.fate === 'move' && isIsoDate(raw.to)) return { planId: raw.planId, fate: 'move', to: raw.to }
  return null
}

function parseDishRefs(raw: unknown): Validation<DishRef[]> {
  if (raw === undefined) return { ok: true, value: [] }
  if (!Array.isArray(raw)) return { ok: false, error: '料理が読めませんでした' }
  const refs: DishRef[] = []
  for (const item of raw) {
    if (isRecord(item) && typeof item.dishId === 'string' && item.dishId) refs.push({ dishId: item.dishId })
    else {
      const name = parseDishName(isRecord(item) ? item.name : undefined)
      if (!name.ok) return name
      refs.push({ name: name.value })
    }
  }
  return { ok: true, value: refs }
}

function parseStart(raw: unknown): Validation<ValidStart> {
  if (!isRecord(raw) || !isIsoDate(raw.date)) return { ok: false, error: '日付が正しくありません' }
  const meal = parseMealSlot(raw.meal)
  if (!meal.ok) return meal
  if (!Array.isArray(raw.plans)) return { ok: false, error: '予定が読めませんでした' }
  const plans: PlanFate[] = []
  for (const item of raw.plans) {
    const fate = parseFate(item)
    if (!fate) return { ok: false, error: '予定が読めませんでした' }
    plans.push(fate)
  }
  const added = parseDishRefs(raw.added)
  if (!added.ok) return added
  return {
    ok: true,
    value: { date: raw.date, meal: meal.value, plans, added: added.value, cooks: ids(raw.cooks) },
  }
}

function parseCooked(raw: unknown): Validation<CookedRequest> {
  if (!isRecord(raw) || !isIsoDate(raw.date)) return { ok: false, error: '日付が正しくありません' }
  const meal = parseMealSlot(raw.meal)
  if (!meal.ok) return meal
  const dishes = parseDishRefs([raw.dish])
  if (!dishes.ok) return dishes
  return { ok: true, value: { date: raw.date, meal: meal.value, dish: dishes.value[0]! } }
}

function parseFinish(raw: unknown): Validation<ValidFinish> {
  if (!isRecord(raw) || !Array.isArray(raw.items)) return { ok: false, error: '入力が読めませんでした' }
  const items: ValidFinish['items'] = []
  for (const item of raw.items) {
    if (!isRecord(item) || typeof item.logId !== 'string' || !item.logId) return { ok: false, error: '料理が読めませんでした' }
    const reaction = parseReaction(item)
    if (!reaction.ok) return reaction
    items.push({ logId: item.logId, ...reaction.value })
  }
  return { ok: true, value: { items } }
}

const dateQuery = validator('query', (query, c: Context<AppEnv>) => ({ date: isIsoDate(query.date) ? query.date : houseToday(c) }))

type Db = ReturnType<typeof getDb>

const activeMembersOf = (db: Db, householdId: string, memberIds: string[]) =>
  memberIds.length === 0
    ? Promise.resolve([])
    : db
        .select({ id: members.id })
        .from(members)
        .where(and(eq(members.householdId, householdId), inArray(members.id, memberIds), isNull(members.archivedAt)))

async function ownsDishes(db: Db, householdId: string, refs: DishRef[]) {
  const wanted = [...new Set(refs.flatMap((r) => ('dishId' in r ? [r.dishId] : [])))]
  if (wanted.length === 0) return true
  const rows = await db
    .select({ id: dishes.id })
    .from(dishes)
    .where(and(eq(dishes.householdId, householdId), inArray(dishes.id, wanted)))
  return rows.length === wanted.length
}

type LogStatements = { logId: string; statements: BatchItem<'sqlite'>[] }

const stillOpen = (householdId: string, planId: string) =>
  and(eq(mealPlans.id, planId), eq(mealPlans.householdId, householdId), isNull(mealPlans.outcome))

const openMeal = (db: Db, householdId: string, mealId: string, at: { date: string; meal: MealSlot }, startedBy: string) =>
  db.insert(meals).values({ id: mealId, householdId, eatenOn: at.date, meal: at.meal, startedBy })

const cookStatements = (db: Db, logId: string, cooks: string[]) =>
  cooks.length > 0 ? [db.insert(cookLogCooks).values(cooks.map((memberId) => ({ logId, memberId })))] : []

function cookPlanStatements(
  db: Db,
  householdId: string,
  mealId: string,
  date: string,
  plan: { id: string; dishId: string },
  cooks: string[],
): LogStatements {
  const logId = crypto.randomUUID()
  return {
    logId,
    statements: [
      db.insert(cookLogs).values({ id: logId, dishId: plan.dishId, cookedOn: date, mealId }),
      ...cookStatements(db, logId, cooks),
      db.update(mealPlans).set({ outcome: 'cooked', cookLogId: logId }).where(stillOpen(householdId, plan.id)),
    ],
  }
}

function addDishStatements(
  db: Db,
  householdId: string,
  mealId: string,
  date: string,
  refs: DishRef[],
  cooks: string[],
): LogStatements[] {
  return refs.map((ref) => {
    const logId = crypto.randomUUID()
    const dishId = 'dishId' in ref ? ref.dishId : dishIdByName(householdId, ref.name)
    return {
      logId,
      statements: [
        ...('name' in ref ? [ensureDish(db, householdId, ref.name)] : []),
        db.insert(cookLogs).values({ id: logId, dishId, cookedOn: date, mealId }),
        ...cookStatements(db, logId, cooks),
      ],
    }
  })
}

const isUniqueViolation = (e: unknown) => e instanceof Error && /UNIQUE constraint failed/.test(`${e.message} ${e.cause ?? ''}`)

export const mealRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/to-ask', dateQuery, async (c) => {
    const { date } = c.req.valid('query')
    const { householdId, memberId } = c.var.auth
    const db = getDb()
    const from = addDays(date, -ASK_DAYS)
    const [plans, started] = await Promise.all([
      listPlans(db, householdId, and(gte(mealPlans.plannedOn, from), lt(mealPlans.plannedOn, date), isNull(mealPlans.outcome))),
      listMeals(db, householdId, and(gte(meals.eatenOn, from), lt(meals.eatenOn, date))),
    ])
    return c.json({ ask: mealsToAsk(plans, date), finish: mealsToFinish(started, memberId, date) }, 200)
  })
  .get('/:id', async (c) => {
    const { householdId } = c.var.auth
    const db = getDb()
    const id = c.req.param('id')
    const [[meal], logs] = await Promise.all([
      listMeals(db, householdId, eq(meals.id, id)),
      listLogs(db, householdId, eq(cookLogs.mealId, id)),
    ])
    if (!meal) return fail(c, 404, NOT_FOUND)
    return c.json({ meal, logs }, 200)
  })
  .post('/', jsonBody<StartMealRequest, ValidStart>(parseStart), async (c) => {
    const input = c.req.valid('json')
    const { householdId, memberId } = c.var.auth
    const db = getDb()
    const today = houseToday(c)
    const [open, [existing], dishesOk, activeCooks] = await Promise.all([
      listPlans(db, householdId, and(eq(mealPlans.plannedOn, input.date), eq(mealPlans.meal, input.meal), isNull(mealPlans.outcome))),
      listMeals(db, householdId, and(eq(meals.eatenOn, input.date), eq(meals.meal, input.meal))),
      ownsDishes(db, householdId, input.added),
      activeMembersOf(db, householdId, input.cooks),
    ])
    if (!dishesOk) return fail(c, 404, '料理が見つかりません')
    if (activeCooks.length !== input.cooks.length) return fail(c, 400, 'メンバーが見つかりません')
    const cooked = input.plans.filter((p) => p.fate === 'cooked')
    const makesMeal = cooked.length + input.added.length > 0
    if (makesMeal) {
      const can = canStartMeal(input.date, today)
      if (!can.ok) return fail(c, can.status, can.error)
    }
    if (!coversPlans(open.map((p) => p.id), input.plans)) return fail(c, 409, CHANGED)
    if (input.plans.some((p) => p.fate === 'move' && p.to < today)) return fail(c, 400, 'ずらす日は今日からにしてください')

    const keepBought: BatchItem<'sqlite'>[] = (
      await Promise.all(input.plans.filter((p) => p.fate === 'stop').map((p) => keepBoughtShares(db, householdId, p.planId)))
    ).flat()
    const rest = input.plans.flatMap((p): BatchItem<'sqlite'>[] =>
      p.fate === 'move'
        ? [db.update(mealPlans).set({ plannedOn: p.to }).where(stillOpen(householdId, p.planId))]
        : p.fate === 'stop'
          ? [db.update(mealPlans).set({ outcome: 'skipped' }).where(stillOpen(householdId, p.planId))]
          : [],
    )
    if (!makesMeal) {
      const [first, ...others] = [...keepBought, ...rest]
      if (first) await db.batch([first, ...others])
      return c.json({ ok: true as const, mealId: null, logIds: [] as string[] }, 200)
    }

    const mealId = existing?.id ?? crypto.randomUUID()
    const dishOf = new Map(open.map((p) => [p.id, p.dishId]))
    const fromPlans = cooked.map((p) =>
      cookPlanStatements(db, householdId, mealId, input.date, { id: p.planId, dishId: dishOf.get(p.planId)! }, input.cooks),
    )
    const fromAdded = addDishStatements(db, householdId, mealId, input.date, input.added, input.cooks)
    const logs = [...fromPlans, ...fromAdded]
    try {
      const [first, ...others] = [
        ...(existing ? [] : [openMeal(db, householdId, mealId, input, memberId)]),
        ...logs.flatMap((l) => l.statements),
        ...keepBought,
        ...rest,
      ]
      await db.batch([first!, ...others])
    } catch (e) {
      if (isUniqueViolation(e)) return fail(c, 409, CHANGED)
      throw e
    }
    return c.json({ ok: true as const, mealId, logIds: logs.map((l) => l.logId) }, 200)
  })
  .post('/cooked', jsonBody<CookedRequest, CookedRequest>(parseCooked), async (c) => {
    const { dish, ...at } = c.req.valid('json')
    const { householdId, memberId } = c.var.auth
    const db = getDb()
    const can = canStartMeal(at.date, houseToday(c))
    if (!can.ok) return fail(c, can.status, can.error)
    const [open, [existing], dishOk] = await Promise.all([
      listPlans(db, householdId, and(eq(mealPlans.plannedOn, at.date), eq(mealPlans.meal, at.meal), isNull(mealPlans.outcome))),
      listMeals(db, householdId, and(eq(meals.eatenOn, at.date), eq(meals.meal, at.meal))),
      ownsDishes(db, householdId, [dish]),
    ])
    if (!dishOk) return fail(c, 404, '料理が見つかりません')
    const mealId = existing?.id ?? crypto.randomUUID()
    const plan = planForDish(open, dish)
    const log = plan
      ? cookPlanStatements(db, householdId, mealId, at.date, plan, [memberId])
      : addDishStatements(db, householdId, mealId, at.date, [dish], [memberId])[0]!
    const [first, ...others] = [
      ...(existing ? [] : [openMeal(db, householdId, mealId, at, memberId)]),
      ...log.statements,
    ]
    try {
      await db.batch([first!, ...others])
    } catch (e) {
      if (isUniqueViolation(e)) return fail(c, 409, CHANGED)
      throw e
    }
    return c.json({ ok: true as const, logId: log.logId }, 200)
  })
  .post('/:id/dishes', jsonBody<AddDishesRequest, { added: DishRef[]; cooks: string[] }>((raw) => {
    const added = parseDishRefs(isRecord(raw) ? raw.added : undefined)
    if (!added.ok) return added
    if (added.value.length === 0) return { ok: false, error: '料理を選んでください' }
    return { ok: true, value: { added: added.value, cooks: ids(isRecord(raw) ? raw.cooks : undefined) } }
  }), async (c) => {
    const { added, cooks } = c.req.valid('json')
    const { householdId } = c.var.auth
    const db = getDb()
    const [[meal], dishesOk, activeCooks] = await Promise.all([
      listMeals(db, householdId, eq(meals.id, c.req.param('id'))),
      ownsDishes(db, householdId, added),
      activeMembersOf(db, householdId, cooks),
    ])
    if (!meal) return fail(c, 404, NOT_FOUND)
    if (!dishesOk) return fail(c, 404, '料理が見つかりません')
    if (activeCooks.length !== cooks.length) return fail(c, 400, 'メンバーが見つかりません')
    const logs = addDishStatements(db, householdId, meal.id, meal.date, added, cooks)
    const [first, ...others] = logs.flatMap((l) => l.statements)
    await db.batch([first!, ...others])
    return c.json({ ok: true as const, logIds: logs.map((l) => l.logId) }, 200)
  })
  .put('/:id/finish', jsonBody<FinishMealRequest, ValidFinish>(parseFinish), async (c) => {
    const { items } = c.req.valid('json')
    const { householdId, memberId } = c.var.auth
    const db = getDb()
    const id = c.req.param('id')
    const [[meal], logs, [self], tagsOk] = await Promise.all([
      listMeals(db, householdId, eq(meals.id, id)),
      db.select({ id: cookLogs.id }).from(cookLogs).where(eq(cookLogs.mealId, id)),
      db.select({ archivedAt: members.archivedAt }).from(members).where(eq(members.id, memberId)),
      ownsReactionTags(db, householdId, items),
    ])
    if (!meal) return fail(c, 404, NOT_FOUND)
    const can = canFinishMeal(true, self?.archivedAt === null)
    if (!can.ok) return fail(c, can.status, can.error)
    if (!tagsOk) return fail(c, 400, 'タグが見つかりません')
    const inMeal = new Set(logs.map((l) => l.id))
    if (items.some((i) => !inMeal.has(i.logId))) return fail(c, 409, CHANGED)

    const now = Date.now()
    const mine = (table: typeof logReactions | typeof logComments, logId: string) =>
      and(eq(table.logId, logId), eq(table.memberId, memberId))
    await db.batch([
      db.insert(mealFinishes).values({ mealId: id, memberId, finishedAt: now }).onConflictDoNothing(),
      ...items.flatMap(({ logId, comment, ...choice }) => {
        const tagIds = reactionTagIds(choice)
        return [
          db.delete(logReactions).where(mine(logReactions, logId)),
          db.delete(logComments).where(mine(logComments, logId)),
          ...(tagIds.length > 0 ? [db.insert(logReactions).values(tagIds.map((tagId) => ({ logId, memberId, tagId })))] : []),
          ...(comment ? [db.insert(logComments).values({ logId, memberId, comment, updatedAt: now })] : []),
        ]
      }),
    ])
    const chef = await cookForMeal(db, householdId, id, houseToday(c), Math.random)
    return c.json({ ok: true as const, chef }, 200)
  })
