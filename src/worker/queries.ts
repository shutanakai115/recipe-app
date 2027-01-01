import { type SQL, and, asc, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import type { Db } from '~/db/client'
import {
  cookLogCooks,
  cookLogs,
  dishTags,
  dishes,
  logComments,
  logReactions,
  mealFinishes,
  mealPlans,
  meals,
  members,
  shoppingItems,
  shoppingMarks,
  tags,
} from '~/db/schema'
import { type ReactionCount, lacksRecipe, summarizeReactions } from '~/lib/dishes'
import { type Ingredient, readIngredients } from '~/lib/ingredients'
import type { Outcome } from '~/lib/plans'
import { dishSearchText } from '~/lib/search'
import { boughtShares, planPortions, portionMarkId } from '~/lib/shopping'
import type { MealSlot } from '~/lib/meal-slots'
import type { ReactionChoice } from '~/lib/reactions'
import { type Tag, type TagKind, orderTags } from '~/lib/tags'

export type Member = { id: string; name: string; archived: boolean }

export type LogEntry = {
  id: string
  dishId: string
  dishName: string
  referenceUrl: string | null
  cookedOn: string
  comment: string | null
  photoKey: string | null
  meal: MealSlot | null
  mealId: string | null
  planned: boolean
  reactions: { memberId: string; tagId: string }[]
  comments: { memberId: string; comment: string }[]
  cooks: string[]
}

export function listMembers(db: Db, householdId: string): Promise<Member[]> {
  return db
    .select({
      id: members.id,
      name: members.name,
      archived: sql<boolean>`${members.archivedAt} is not null`.mapWith(Boolean),
    })
    .from(members)
    .where(eq(members.householdId, householdId))
    .orderBy(sql`${members.archivedAt} is not null`, asc(members.createdAt))
}

export const activeOnly = (list: Member[]) => list.filter((m) => !m.archived)

function groupBy<T, V>(rows: T[], keyOf: (row: T) => string, pick: (row: T) => V) {
  const groups = new Map<string, V[]>()
  for (const row of rows) {
    const key = keyOf(row)
    const list = groups.get(key) ?? []
    list.push(pick(row))
    groups.set(key, list)
  }
  return groups
}

const planOfLog = alias(mealPlans, 'plan_of_log')

export async function listLogs(db: Db, householdId: string, where?: SQL): Promise<LogEntry[]> {
  const inHousehold = and(eq(dishes.householdId, householdId), where)
  const [logs, reactions, comments, cooks] = await Promise.all([
    db
      .select({
        id: cookLogs.id,
        dishId: cookLogs.dishId,
        dishName: dishes.name,
        referenceUrl: dishes.referenceUrl,
        cookedOn: cookLogs.cookedOn,
        comment: cookLogs.comment,
        photoKey: cookLogs.photoKey,
        meal: sql<MealSlot | null>`case when ${meals.id} is null then ${planOfLog.meal} else ${meals.meal} end`,
        mealId: cookLogs.mealId,
        planned: sql<boolean>`${planOfLog.id} is not null`.mapWith(Boolean),
      })
      .from(cookLogs)
      .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
      .leftJoin(planOfLog, eq(planOfLog.cookLogId, cookLogs.id))
      .leftJoin(meals, eq(meals.id, cookLogs.mealId))
      .where(inHousehold)
      .orderBy(desc(cookLogs.cookedOn), desc(cookLogs.createdAt)),
    db
      .select({ logId: logReactions.logId, memberId: logReactions.memberId, tagId: logReactions.tagId })
      .from(logReactions)
      .innerJoin(cookLogs, eq(cookLogs.id, logReactions.logId))
      .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
      .innerJoin(members, eq(members.id, logReactions.memberId))
      .where(inHousehold),
    db
      .select({ logId: logComments.logId, memberId: logComments.memberId, comment: logComments.comment })
      .from(logComments)
      .innerJoin(cookLogs, eq(cookLogs.id, logComments.logId))
      .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
      .innerJoin(members, eq(members.id, logComments.memberId))
      .where(inHousehold)
      .orderBy(asc(members.createdAt)),
    db
      .select({ logId: cookLogCooks.logId, memberId: cookLogCooks.memberId })
      .from(cookLogCooks)
      .innerJoin(cookLogs, eq(cookLogs.id, cookLogCooks.logId))
      .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
      .innerJoin(members, eq(members.id, cookLogCooks.memberId))
      .where(inHousehold)
      .orderBy(asc(members.createdAt)),
  ])
  const byLog = (row: { logId: string }) => row.logId
  const reactionsByLog = groupBy(reactions, byLog, ({ memberId, tagId }) => ({ memberId, tagId }))
  const commentsByLog = groupBy(comments, byLog, ({ memberId, comment }) => ({ memberId, comment }))
  const cooksByLog = groupBy(cooks, byLog, (c) => c.memberId)
  return logs.map((log) => ({
    ...log,
    reactions: reactionsByLog.get(log.id) ?? [],
    comments: commentsByLog.get(log.id) ?? [],
    cooks: cooksByLog.get(log.id) ?? [],
  }))
}

export function logInHousehold(db: Db, householdId: string, logId: string) {
  return and(
    eq(cookLogs.id, logId),
    inArray(
      cookLogs.dishId,
      db.select({ id: dishes.id }).from(dishes).where(eq(dishes.householdId, householdId)),
    ),
  )
}

// drizzle renders the outer dishes.id without its table name in a correlated subquery
export const dishStats = {
  count: sql<number>`(select count(*) from cook_logs l where l.dish_id = dishes.id)`,
  lastCookedOn: sql<
    string | null
  >`(select max(l.cooked_on) from cook_logs l where l.dish_id = dishes.id)`,
  photoKey: sql<
    string | null
  >`coalesce((select l.photo_key from cook_logs l where l.dish_id = dishes.id and l.photo_key is not null order by l.cooked_on desc, l.created_at desc limit 1), dishes.photo_key)`,
}

export const nextPlannedOn = (from: string) =>
  sql<
    string | null
  >`(select min(p.planned_on) from meal_plans p where p.dish_id = dishes.id and p.outcome is null and p.planned_on >= ${from})`

export type DishSummary = {
  id: string
  name: string
  referenceUrl: string | null
  count: number
  lastCookedOn: string | null
  photoKey: string | null
  nextPlannedOn: string | null
  courseTagIds: string[]
  reactions: ReactionCount[]
  score: number
  disliked: boolean
  tagIds: string[]
  searchText: string
  lacksRecipe: boolean
}

export async function listDishSummaries(db: Db, householdId: string, today: string, where?: SQL): Promise<DishSummary[]> {
  const inHousehold = eq(dishes.householdId, householdId)
  const [rows, courses, reactions, comments] = await Promise.all([
    db
      .select({
        id: dishes.id,
        name: dishes.name,
        referenceUrl: dishes.referenceUrl,
        ingredients: dishes.ingredients,
        memo: dishes.memo,
        ...dishStats,
        nextPlannedOn: nextPlannedOn(today),
      })
      .from(dishes)
      .where(and(inHousehold, where)),
    db
      .select({ dishId: dishTags.dishId, tagId: dishTags.tagId })
      .from(dishTags)
      .innerJoin(dishes, eq(dishes.id, dishTags.dishId))
      .where(inHousehold),
    db
      .select({ dishId: cookLogs.dishId, tagId: logReactions.tagId, name: tags.name, key: tags.key })
      .from(logReactions)
      .innerJoin(cookLogs, eq(cookLogs.id, logReactions.logId))
      .innerJoin(tags, eq(tags.id, logReactions.tagId))
      .where(eq(tags.householdId, householdId)),
    db
      .select({ dishId: cookLogs.dishId, comment: logComments.comment, legacy: cookLogs.comment })
      .from(cookLogs)
      .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
      .leftJoin(logComments, eq(logComments.logId, cookLogs.id))
      .where(inHousehold),
  ])
  const byDish = (row: { dishId: string }) => row.dishId
  const coursesByDish = groupBy(courses, byDish, (r) => r.tagId)
  const reactionsByDish = groupBy(reactions, byDish, ({ tagId, name, key }) => ({ tagId, name, key }))
  const commentsByDish = groupBy(comments, byDish, (r) => [r.comment, r.legacy])
  return rows.map(({ ingredients: savedIngredients, memo, ...row }) => {
    const ingredients = readIngredients(savedIngredients)
    const courseTagIds = coursesByDish.get(row.id) ?? []
    const summary = summarizeReactions(reactionsByDish.get(row.id) ?? [])
    return {
      ...row,
      courseTagIds,
      ...summary,
      tagIds: [...courseTagIds, ...summary.reactions.map((r) => r.tagId)],
      searchText: dishSearchText([
        row.name,
        ...ingredients.map((i) => i.name),
        memo,
        ...new Set((commentsByDish.get(row.id) ?? []).flat()),
      ]),
      lacksRecipe: lacksRecipe({ referenceUrl: row.referenceUrl, ingredients, memo }),
    }
  })
}

// drizzle cannot emit the partial index's WHERE on the conflict target, so ignore all conflicts
export function ensureDish(db: Db, householdId: string, name: string) {
  return db.insert(dishes).values({ id: crypto.randomUUID(), householdId, name }).onConflictDoNothing()
}

export const dishIdByName = (householdId: string, name: string) =>
  sql`(select id from dishes where household_id = ${householdId} and name = ${name})`

export const householdServings = (householdId: string) =>
  sql`(select max(1, count(*)) from members where household_id = ${householdId} and archived_at is null)`

export type TagEntry = Tag & { uses: number }

export async function listTags(db: Db, householdId: string): Promise<TagEntry[]> {
  const rows = await db
    .select({
      id: tags.id,
      kind: tags.kind,
      name: tags.name,
      key: tags.key,
      createdAt: tags.createdAt,
      uses: sql<number>`(select count(*) from dish_tags d where d.tag_id = tags.id) + (select count(*) from log_reactions r where r.tag_id = tags.id)`,
    })
    .from(tags)
    .where(eq(tags.householdId, householdId))
  return orderTags(rows).map(({ createdAt: _, ...tag }) => tag)
}

export async function ownsTags(db: Db, householdId: string, kind: TagKind, ids: string[]) {
  if (ids.length === 0) return true
  const rows = await db
    .select({ id: tags.id })
    .from(tags)
    .where(and(eq(tags.householdId, householdId), eq(tags.kind, kind), inArray(tags.id, ids)))
  return rows.length === ids.length
}

export async function ownsReactionTags(db: Db, householdId: string, choices: ReactionChoice[]) {
  const ratings = choices.flatMap((c) => (c.ratingTagId === null ? [] : [c.ratingTagId]))
  const [ratingsOk, memosOk] = await Promise.all([
    ownsTags(db, householdId, 'rating', [...new Set(ratings)]),
    ownsTags(db, householdId, 'memo', [...new Set(choices.flatMap((c) => c.memoTagIds))]),
  ])
  return ratingsOk && memosOk
}

export const openPlansFrom = (today: string) => and(gte(mealPlans.plannedOn, today), isNull(mealPlans.outcome))

export type PlanEntry = {
  id: string
  dishId: string
  dishName: string
  plannedOn: string
  note: string | null
  servings: number
  outcome: Outcome | null
  meal: MealSlot
  cookLogId: string | null
  createdAt: number
  referenceUrl: string | null
  dishServings: number
  ingredients: Ingredient[]
  photoKey: string | null
}

export async function listPlans(db: Db, householdId: string, where?: SQL): Promise<PlanEntry[]> {
  const rows = await db
    .select({
      id: mealPlans.id,
      dishId: mealPlans.dishId,
      dishName: dishes.name,
      plannedOn: mealPlans.plannedOn,
      note: mealPlans.note,
      servings: mealPlans.servings,
      outcome: mealPlans.outcome,
      meal: mealPlans.meal,
      cookLogId: mealPlans.cookLogId,
      createdAt: mealPlans.createdAt,
      referenceUrl: dishes.referenceUrl,
      dishServings: dishes.servings,
      ingredients: dishes.ingredients,
      photoKey: dishStats.photoKey,
    })
    .from(mealPlans)
    .innerJoin(dishes, eq(dishes.id, mealPlans.dishId))
    .where(and(eq(mealPlans.householdId, householdId), where))
    .orderBy(asc(mealPlans.plannedOn), asc(mealPlans.createdAt))
  return rows.map((row) => ({ ...row, outcome: row.outcome ?? null, ingredients: readIngredients(row.ingredients) }))
}

export async function keepBoughtShares(db: Db, householdId: string, planId: string) {
  const [plans, marks] = await Promise.all([
    listPlans(db, householdId, eq(mealPlans.id, planId)),
    db
      .select({ key: shoppingMarks.ingredientKey, state: shoppingMarks.state, updatedAt: shoppingMarks.updatedAt })
      .from(shoppingMarks)
      .where(eq(shoppingMarks.mealPlanId, planId)),
  ])
  const open = plans.filter((p) => p.outcome === null)
  const rows = boughtShares(
    planPortions(open, new Map(marks.map((m) => [portionMarkId(planId, m.key), { state: m.state, updatedAt: m.updatedAt }]))),
  )
  const now = Date.now()
  const items = rows.map((row, i) => ({
    id: crypto.randomUUID(),
    householdId,
    ...row,
    state: 'bought' as const,
    createdAt: now + i,
    updatedAt: now,
  }))
  return chunkRows(items).map((chunk) => db.insert(shoppingItems).values(chunk))
}

export const D1_MAX_PARAMS = 100

export function chunkRows<T extends Record<string, unknown>>(rows: T[]): T[][] {
  const columns = Math.max(1, ...rows.map((r) => Object.keys(r).length))
  const size = Math.max(1, Math.floor(D1_MAX_PARAMS / columns))
  return Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size))
}

export type MealEntry = {
  id: string
  date: string
  meal: MealSlot
  startedBy: string | null
  finishedBy: string[]
}

export async function listMeals(db: Db, householdId: string, where?: SQL): Promise<MealEntry[]> {
  const inHousehold = and(eq(meals.householdId, householdId), where)
  const [rows, finishes] = await Promise.all([
    db
      .select({ id: meals.id, date: meals.eatenOn, meal: meals.meal, startedBy: meals.startedBy })
      .from(meals)
      .where(inHousehold)
      .orderBy(asc(meals.eatenOn), asc(meals.createdAt)),
    db
      .select({ mealId: mealFinishes.mealId, memberId: mealFinishes.memberId })
      .from(mealFinishes)
      .innerJoin(meals, eq(meals.id, mealFinishes.mealId))
      .where(inHousehold)
      .orderBy(asc(mealFinishes.finishedAt)),
  ])
  const byMeal = groupBy(finishes, (f) => f.mealId, (f) => f.memberId)
  return rows.map((row) => ({ ...row, finishedBy: byMeal.get(row.id) ?? [] }))
}

export const deleteEmptyMeals = (db: Db, householdId: string) =>
  db
    .delete(meals)
    .where(and(eq(meals.householdId, householdId), sql`not exists (select 1 from cook_logs l where l.meal_id = ${meals.id})`))
