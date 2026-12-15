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
import { type ReactionCount, summarizeReactions } from '~/lib/dishes'
import { type Ingredient, readIngredients } from '~/lib/ingredients'
import type { Outcome } from '~/lib/plans'
import { dishSearchText } from '~/lib/search'
import { boughtShares, planPortions, portionMarkId } from '~/lib/shopping'
import { DEFAULT_MEAL_NAME, type Tag, type TagKind } from '~/lib/tags'

// archived は外したメンバー。名前は過去の反応・コメント・作った人の表示に使うので、外しても読む
export type Member = { id: string; name: string; archived: boolean }

export type LogEntry = {
  id: string
  dishId: string
  dishName: string
  referenceUrl: string | null
  cookedOn: string
  // 前の版の記録のコメント(誰が書いたかは持たない)
  comment: string | null
  photoKey: string | null
  // この記録の時間のタグ(献立カードを時間ごとにまとめる)。食事の時間、無ければ結んだ予定の時間
  mealTagId: string | null
  // いただきますで作った記録の食事。planned は予定から作った記録か(予定になかった料理は false)
  mealId: string | null
  planned: boolean
  // 一人ずつの反応のタグとコメント。メンバーの足した順
  reactions: { memberId: string; tagId: string }[]
  comments: { memberId: string; comment: string }[]
  // 作った人の member id。メンバーの足した順
  cooks: string[]
}

// 外していないメンバーを足した順で先に、外したメンバーをそのあとに返す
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

// その家の記録を新しい順に読む。where で日付や料理を足して絞る
export async function listLogs(db: Db, householdId: string, where?: SQL): Promise<LogEntry[]> {
  const inHousehold = and(eq(dishes.householdId, householdId), where)
  const logs = await db
    .select({
      id: cookLogs.id,
      dishId: cookLogs.dishId,
      dishName: dishes.name,
      referenceUrl: dishes.referenceUrl,
      cookedOn: cookLogs.cookedOn,
      comment: cookLogs.comment,
      photoKey: cookLogs.photoKey,
      mealTagId: sql<string | null>`case when ${meals.id} is null then ${planOfLog.mealTagId} else ${meals.mealTagId} end`,
      mealId: cookLogs.mealId,
      planned: sql<boolean>`${planOfLog.id} is not null`.mapWith(Boolean),
    })
    .from(cookLogs)
    .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
    .leftJoin(planOfLog, eq(planOfLog.cookLogId, cookLogs.id))
    .leftJoin(meals, eq(meals.id, cookLogs.mealId))
    .where(inHousehold)
    .orderBy(desc(cookLogs.cookedOn), desc(cookLogs.createdAt))
  if (logs.length === 0) return []

  const [reactions, comments, cooks] = await Promise.all([
    db
      .select({ logId: logReactions.logId, memberId: logReactions.memberId, tagId: logReactions.tagId })
      .from(logReactions)
      .innerJoin(cookLogs, eq(cookLogs.id, logReactions.logId))
      .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
      .innerJoin(members, eq(members.id, logReactions.memberId))
      .innerJoin(tags, eq(tags.id, logReactions.tagId))
      .where(inHousehold)
      .orderBy(asc(members.createdAt), asc(tags.createdAt)),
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

// その家の記録 id だけに当たる条件。他の家の記録 id を渡されたら何にも当たらない
export function logInHousehold(db: Db, householdId: string, logId: string) {
  return and(
    eq(cookLogs.id, logId),
    inArray(
      cookLogs.dishId,
      db.select({ id: dishes.id }).from(dishes).where(eq(dishes.householdId, householdId)),
    ),
  )
}

// 料理の集計。どれも cook_logs だけから数え、予定は入れない。
// 相関サブクエリなので、drizzle が表名なしで出す外側の dishes.id は文字で書く
export const dishStats = {
  count: sql<number>`(select count(*) from cook_logs l where l.dish_id = dishes.id)`,
  lastCookedOn: sql<
    string | null
  >`(select max(l.cooked_on) from cook_logs l where l.dish_id = dishes.id)`,
  // その料理に出す写真。作った記録の一番新しい写真、無ければ料理の写真
  photoKey: sql<
    string | null
  >`coalesce((select l.photo_key from cook_logs l where l.dish_id = dishes.id and l.photo_key is not null order by l.cooked_on desc, l.created_at desc limit 1), dishes.photo_key)`,
}

// その料理のいちばん近い、まだ状態の決まっていない予定の日(from 以降)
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
  // 品目のタグ
  courseTagIds: string[]
  // 記録に付いた反応(タグごとの数)。liked は また食べたい・お気に入りの数、disliked は苦手が付いているか
  reactions: ReactionCount[]
  liked: number
  disliked: boolean
  // 絞り込みに使うタグ(品目のタグと、記録に付いた反応のタグ)
  tagIds: string[]
  // 言葉の検索に使う文字(料理名・材料・メモ・コメント。src/lib/search.ts でそろえたもの)
  searchText: string
}

// 料理の一覧と献立に追加するシートの料理。where で作った人などを足して絞る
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
      .innerJoin(tags, eq(tags.id, dishTags.tagId))
      .where(inHousehold)
      .orderBy(asc(tags.createdAt)),
    db
      .select({ dishId: cookLogs.dishId, tagId: logReactions.tagId, name: tags.name })
      .from(logReactions)
      .innerJoin(cookLogs, eq(cookLogs.id, logReactions.logId))
      .innerJoin(tags, eq(tags.id, logReactions.tagId))
      .where(eq(tags.householdId, householdId))
      .orderBy(asc(tags.createdAt)),
    db
      .select({ dishId: cookLogs.dishId, comment: logComments.comment, legacy: cookLogs.comment })
      .from(cookLogs)
      .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
      .leftJoin(logComments, eq(logComments.logId, cookLogs.id))
      .where(inHousehold),
  ])
  const byDish = (row: { dishId: string }) => row.dishId
  const coursesByDish = groupBy(courses, byDish, (r) => r.tagId)
  const reactionsByDish = groupBy(reactions, byDish, ({ tagId, name }) => ({ tagId, name }))
  const commentsByDish = groupBy(comments, byDish, (r) => [r.comment, r.legacy])
  return rows.map(({ ingredients, memo, ...row }) => {
    const courseTagIds = coursesByDish.get(row.id) ?? []
    const summary = summarizeReactions(reactionsByDish.get(row.id) ?? [])
    return {
      ...row,
      courseTagIds,
      ...summary,
      tagIds: [...courseTagIds, ...summary.reactions.map((r) => r.tagId)],
      searchText: dishSearchText([
        row.name,
        ...readIngredients(ingredients).map((i) => i.name),
        memo,
        ...new Set((commentsByDish.get(row.id) ?? []).flat()),
      ]),
    }
  })
}

// 料理を名前で作る(記録0件・材料なし・2人分)。同じ名前の料理があれば何もしない。
// 名前の重複の索引は名前のある料理だけに効く部分索引で、衝突の対象を書くには同じ条件が要る。
// drizzle はその条件を正しい位置に書けないので、対象を書かずに衝突をすべて無視する(id は乱数なので重ならない)
export function ensureDish(db: Db, householdId: string, name: string) {
  return db.insert(dishes).values({ id: crypto.randomUUID(), householdId, name }).onConflictDoNothing()
}

// 同じバッチで ensureDish した料理の id
export const dishIdByName = (householdId: string, name: string) =>
  sql`(select id from dishes where household_id = ${householdId} and name = ${name})`

// 家の外していないメンバーの数(0人なら1)。予定の人数の初期値
export const householdServings = (householdId: string) =>
  sql`(select max(1, count(*)) from members where household_id = ${householdId} and archived_at is null)`

// 予定の時間の初期値(家の「夕食」のタグ。消してあれば空)
export const defaultMealTagId = (householdId: string) =>
  sql`(select id from tags where household_id = ${householdId} and kind = 'meal' and name = ${DEFAULT_MEAL_NAME})`

export type TagEntry = Tag & { uses: number }

// その家のタグ。種類ごとに足した順。uses は付けた数(よく使うタグを出すのに使う)
export function listTags(db: Db, householdId: string): Promise<TagEntry[]> {
  return db
    .select({
      id: tags.id,
      kind: tags.kind,
      name: tags.name,
      uses: sql<number>`(select count(*) from dish_tags d where d.tag_id = tags.id) + (select count(*) from log_reactions r where r.tag_id = tags.id) + (select count(*) from meal_plans p where p.meal_tag_id = tags.id)`,
    })
    .from(tags)
    .where(eq(tags.householdId, householdId))
    .orderBy(asc(tags.createdAt), asc(tags.name))
}

// 送られてきたタグの id が、どれもこの家のその種類のタグか
export async function ownsTags(db: Db, householdId: string, kind: TagKind, ids: string[]) {
  if (ids.length === 0) return true
  const rows = await db
    .select({ id: tags.id })
    .from(tags)
    .where(and(eq(tags.householdId, householdId), eq(tags.kind, kind), inArray(tags.id, ids)))
  return rows.length === ids.length
}

// 今日以降の、まだ状態の決まっていない予定(買い物リストに材料を出す予定)
export const openPlansFrom = (today: string) => and(gte(mealPlans.plannedOn, today), isNull(mealPlans.outcome))

export type PlanEntry = {
  id: string
  dishId: string
  dishName: string
  plannedOn: string
  note: string | null
  servings: number
  outcome: Outcome | null
  mealTagId: string | null
  cookLogId: string | null
  createdAt: number
  referenceUrl: string | null
  dishServings: number
  ingredients: Ingredient[]
  photoKey: string | null
}

// その家の予定を日付の順に読む。where で日付や料理を足して絞る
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
      mealTagId: mealPlans.mealTagId,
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

// 予定をやめる・別の料理を作ったときに、その予定の分で買ってあった物を、手で足した「買った物」にする文。
// 予定を消す・閉じる文と同じバッチで流す
export async function keepBoughtShares(db: Db, householdId: string, planId: string) {
  const [plans, marks] = await Promise.all([
    listPlans(db, householdId, eq(mealPlans.id, planId)),
    db
      .select({ key: shoppingMarks.ingredientKey, state: shoppingMarks.state, updatedAt: shoppingMarks.updatedAt })
      .from(shoppingMarks)
      .where(eq(shoppingMarks.mealPlanId, planId)),
  ])
  // 状態の付いた予定(作った予定など)はもう買い物リストに出ていないので、何も残さない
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

// D1 は1つの文に渡せる値が100個まで。複数行の insert は、1行の列の数から割った行数ずつに分ける
export const D1_MAX_PARAMS = 100

export function chunkRows<T extends Record<string, unknown>>(rows: T[]): T[][] {
  const columns = Math.max(1, ...rows.map((r) => Object.keys(r).length))
  const size = Math.max(1, Math.floor(D1_MAX_PARAMS / columns))
  return Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size))
}

export type MealEntry = {
  id: string
  date: string
  mealTagId: string | null
  startedBy: string | null
  // ごちそうさまを送った人(送った順)
  finishedBy: string[]
}

// その家のいただきますを押した食事。where で日付などを足して絞る
export async function listMeals(db: Db, householdId: string, where?: SQL): Promise<MealEntry[]> {
  const inHousehold = and(eq(meals.householdId, householdId), where)
  const [rows, finishes] = await Promise.all([
    db
      .select({ id: meals.id, date: meals.eatenOn, mealTagId: meals.mealTagId, startedBy: meals.startedBy })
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

// 記録を消したあとに、記録の残っていない食事を消す文(記録を消す文と同じバッチで流す)。
// 相関サブクエリなので、drizzle が表名なしで出す外側の meals.id は文字で書く
export const deleteEmptyMeals = (db: Db, householdId: string) =>
  db
    .delete(meals)
    .where(and(eq(meals.householdId, householdId), sql`not exists (select 1 from cook_logs l where l.meal_id = meals.id)`))
