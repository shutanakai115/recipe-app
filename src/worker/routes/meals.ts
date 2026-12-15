import { and, eq, gte, inArray, isNull, lt } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { cookLogCooks, cookLogs, dishes, logComments, logReactions, mealFinishes, mealPlans, meals, members } from '~/db/schema'
import { addDays, isIsoDate, todayInJapan } from '~/lib/dates'
import { type ReactionInput, type Validation, type ValidReaction, parseDishName, parseReaction } from '~/lib/log-input'
import { type PlanFate, canFinishMeal, canStartMeal, coversPlans, mealsToAsk, mealsToFinish } from '~/lib/meals'
import { ASK_DAYS } from '~/lib/plans'
import {
  dishIdByName,
  ensureDish,
  keepBoughtShares,
  listLogs,
  listMeals,
  listMembers,
  listPlans,
  ownsTags,
} from '../queries'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

const NOT_FOUND = '食事が見つかりません'
const CHANGED = '予定が変わりました。開き直してください'

type DishRef = { dishId: string } | { name: string }

// いただきます。食事の予定をどれも「作った」「ずらす」「やめる」に分け、予定にない料理を足し、作った人を食事に1回選ぶ
export type StartMealRequest = {
  date: string
  mealTagId: string | null
  plans: PlanFate[]
  added?: DishRef[]
  cooks?: string[]
}
type ValidStart = { date: string; mealTagId: string | null; plans: PlanFate[]; added: DishRef[]; cooks: string[] }

export type AddDishesRequest = { added: DishRef[] }

// ごちそうさま。食事の料理ごとに、自分の反応のタグとひとこと(どれも空でよい)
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
  if (raw.mealTagId !== null && (typeof raw.mealTagId !== 'string' || !raw.mealTagId)) {
    return { ok: false, error: '時間が読めませんでした' }
  }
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
    value: { date: raw.date, mealTagId: raw.mealTagId, plans, added: added.value, cooks: ids(raw.cooks) },
  }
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

const dateQuery = validator('query', (query) => ({ date: isIsoDate(query.date) ? query.date : todayInJapan() }))

const sameMealTag = (column: typeof mealPlans.mealTagId | typeof meals.mealTagId, mealTagId: string | null) =>
  mealTagId === null ? isNull(column) : eq(column, mealTagId)

type Db = ReturnType<typeof getDb>

// 送られてきた料理の id が、どれもこの家の料理か
async function ownsDishes(db: Db, householdId: string, refs: DishRef[]) {
  const wanted = [...new Set(refs.flatMap((r) => ('dishId' in r ? [r.dishId] : [])))]
  if (wanted.length === 0) return true
  const rows = await db
    .select({ id: dishes.id })
    .from(dishes)
    .where(and(eq(dishes.householdId, householdId), inArray(dishes.id, wanted)))
  return rows.length === wanted.length
}

// 料理を足す文(記録・作った人。新しい名前なら料理も作る)。logId を返す
type LogStatements = { logId: string; statements: BatchItem<'sqlite'>[] }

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
        ...(cooks.length > 0 ? [db.insert(cookLogCooks).values(cooks.map((memberId) => ({ logId, memberId })))] : []),
      ],
    }
  })
}

const isUniqueViolation = (e: unknown) => e instanceof Error && /UNIQUE constraint failed/.test(`${e.message} ${e.cause ?? ''}`)

// いただきます・ごちそうさま。どれも Cookie の端末の家の食事だけを扱う
export const mealRoutes = new Hono<AppEnv>()
  .use(requireSession)
  // 上の枠で聞くもの。いただきますを押さなかった前の日の食事と、この端末の人がごちそうさまを送っていない前の日の食事。date は画面の今日
  .get('/to-ask', dateQuery, async (c) => {
    const { date } = c.req.valid('query')
    const { householdId, memberId } = c.var.auth
    const db = getDb()
    const from = addDays(date, -ASK_DAYS)
    const [plans, started] = await Promise.all([
      listPlans(db, householdId, and(gte(mealPlans.plannedOn, from), lt(mealPlans.plannedOn, date), isNull(mealPlans.outcome))),
      listMeals(db, householdId, and(gte(meals.eatenOn, from), lt(meals.eatenOn, date))),
    ])
    return c.json({ ask: mealsToAsk(plans, started, date), finish: mealsToFinish(started, memberId, date) }, 200)
  })
  .get('/:id', async (c) => {
    const { householdId } = c.var.auth
    const db = getDb()
    const id = c.req.param('id')
    const [[meal], logs, memberList] = await Promise.all([
      listMeals(db, householdId, eq(meals.id, id)),
      listLogs(db, householdId, eq(cookLogs.mealId, id)),
      listMembers(db, householdId),
    ])
    if (!meal) return fail(c, 404, NOT_FOUND)
    return c.json({ meal, logs, members: memberList }, 200)
  })
  // いただきます。作った料理が1つも無ければ、予定をずらす・やめるだけで、食事は作らない。
  // 時間のある食事を2人がほぼ同時に押したら、一意の索引で後の1人を断る(先の1人の分だけが残る)。時間なしの食事は索引が効かず、前に読んだ行でだけ断る
  .post('/', jsonBody<StartMealRequest, ValidStart>(parseStart), async (c) => {
    const input = c.req.valid('json')
    const { householdId, memberId } = c.var.auth
    const db = getDb()
    const today = todayInJapan()
    const [open, [existing], tagOk, dishesOk, activeCooks] = await Promise.all([
      listPlans(db, householdId, and(eq(mealPlans.plannedOn, input.date), sameMealTag(mealPlans.mealTagId, input.mealTagId), isNull(mealPlans.outcome))),
      listMeals(db, householdId, and(eq(meals.eatenOn, input.date), sameMealTag(meals.mealTagId, input.mealTagId))),
      input.mealTagId === null ? Promise.resolve(true) : ownsTags(db, householdId, 'meal', [input.mealTagId]),
      ownsDishes(db, householdId, input.added),
      input.cooks.length === 0
        ? Promise.resolve([])
        : db
            .select({ id: members.id })
            .from(members)
            .where(and(eq(members.householdId, householdId), inArray(members.id, input.cooks), isNull(members.archivedAt))),
    ])
    if (!tagOk) return fail(c, 400, '時間が見つかりません')
    if (!dishesOk) return fail(c, 404, '料理が見つかりません')
    if (activeCooks.length !== input.cooks.length) return fail(c, 400, 'メンバーが見つかりません')
    const cooked = input.plans.filter((p) => p.fate === 'cooked')
    const makesMeal = cooked.length + input.added.length > 0
    if (makesMeal) {
      const can = canStartMeal(input.date, existing !== undefined, today)
      if (!can.ok) return fail(c, can.status, can.error)
    }
    if (!coversPlans(open.map((p) => p.id), input.plans)) return fail(c, 409, CHANGED)
    if (input.plans.some((p) => p.fate === 'move' && p.to < today)) return fail(c, 400, 'ずらす日は今日からにしてください')

    const stillOpen = (planId: string) => and(eq(mealPlans.id, planId), eq(mealPlans.householdId, householdId), isNull(mealPlans.outcome))
    const keepBought: BatchItem<'sqlite'>[] = (
      await Promise.all(input.plans.filter((p) => p.fate === 'stop').map((p) => keepBoughtShares(db, householdId, p.planId)))
    ).flat()
    const rest = input.plans.flatMap((p): BatchItem<'sqlite'>[] =>
      p.fate === 'move'
        ? [db.update(mealPlans).set({ plannedOn: p.to }).where(stillOpen(p.planId))]
        : p.fate === 'stop'
          ? [db.update(mealPlans).set({ outcome: 'skipped' }).where(stillOpen(p.planId))]
          : [],
    )
    if (!makesMeal) {
      const [first, ...others] = [...keepBought, ...rest]
      if (first) await db.batch([first, ...others])
      return c.json({ ok: true as const, mealId: null, logIds: [] as string[] }, 200)
    }

    const mealId = crypto.randomUUID()
    const dishOf = new Map(open.map((p) => [p.id, p.dishId]))
    const fromPlans = cooked.map((p): LogStatements => {
      const logId = crypto.randomUUID()
      return {
        logId,
        statements: [
          db.insert(cookLogs).values({ id: logId, dishId: dishOf.get(p.planId)!, cookedOn: input.date, mealId }),
          ...(input.cooks.length > 0 ? [db.insert(cookLogCooks).values(input.cooks.map((cook) => ({ logId, memberId: cook })))] : []),
          db.update(mealPlans).set({ outcome: 'cooked', cookLogId: logId }).where(stillOpen(p.planId)),
        ],
      }
    })
    const fromAdded = addDishStatements(db, householdId, mealId, input.date, input.added, input.cooks)
    const logs = [...fromPlans, ...fromAdded]
    try {
      await db.batch([
        db.insert(meals).values({ id: mealId, householdId, eatenOn: input.date, mealTagId: input.mealTagId, startedBy: memberId }),
        ...logs.flatMap((l) => l.statements),
        ...keepBought,
        ...rest,
      ])
    } catch (e) {
      if (isUniqueViolation(e)) return fail(c, 409, 'この食事はもういただきますしてあります')
      throw e
    }
    return c.json({ ok: true as const, mealId, logIds: logs.map((l) => l.logId) }, 200)
  })
  // いただきますのあとに料理を足す。作った人は、その食事の記録の作った人と同じにする
  .post('/:id/dishes', jsonBody<AddDishesRequest, { added: DishRef[] }>((raw) => {
    const added = parseDishRefs(isRecord(raw) ? raw.added : undefined)
    if (!added.ok) return added
    if (added.value.length === 0) return { ok: false, error: '料理を選んでください' }
    return { ok: true, value: { added: added.value } }
  }), async (c) => {
    const { added } = c.req.valid('json')
    const { householdId } = c.var.auth
    const db = getDb()
    const id = c.req.param('id')
    const [[meal], dishesOk, cooks] = await Promise.all([
      listMeals(db, householdId, eq(meals.id, id)),
      ownsDishes(db, householdId, added),
      db
        .selectDistinct({ memberId: cookLogCooks.memberId })
        .from(cookLogCooks)
        .innerJoin(cookLogs, eq(cookLogs.id, cookLogCooks.logId))
        .where(eq(cookLogs.mealId, id)),
    ])
    if (!meal) return fail(c, 404, NOT_FOUND)
    if (!dishesOk) return fail(c, 404, '料理が見つかりません')
    const logs = addDishStatements(db, householdId, meal.id, meal.date, added, cooks.map((r) => r.memberId))
    const [first, ...others] = logs.flatMap((l) => l.statements)
    await db.batch([first!, ...others])
    return c.json({ ok: true as const, logIds: logs.map((l) => l.logId) }, 200)
  })
  // ごちそうさま。この端末の人の分だけ、料理ごとに反応とひとことを付け直す。送り直すと上書きする
  .put('/:id/finish', jsonBody<FinishMealRequest, ValidFinish>(parseFinish), async (c) => {
    const { items } = c.req.valid('json')
    const { householdId, memberId } = c.var.auth
    const db = getDb()
    const id = c.req.param('id')
    const [[meal], logs, [self], tagsOk] = await Promise.all([
      listMeals(db, householdId, eq(meals.id, id)),
      db.select({ id: cookLogs.id }).from(cookLogs).where(eq(cookLogs.mealId, id)),
      db.select({ archivedAt: members.archivedAt }).from(members).where(eq(members.id, memberId)),
      ownsTags(db, householdId, 'reaction', [...new Set(items.flatMap((i) => i.tagIds))]),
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
      ...items.flatMap(({ logId, tagIds, comment }) => [
        db.delete(logReactions).where(mine(logReactions, logId)),
        db.delete(logComments).where(mine(logComments, logId)),
        ...(tagIds.length > 0 ? [db.insert(logReactions).values(tagIds.map((tagId) => ({ logId, memberId, tagId })))] : []),
        ...(comment ? [db.insert(logComments).values({ logId, memberId, comment, updatedAt: now })] : []),
      ]),
    ])
    return c.json({ ok: true as const }, 200)
  })
