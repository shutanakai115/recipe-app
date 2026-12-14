import { type SQL, and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import type { Db } from '~/db/client'
import { cookLogCooks, cookLogs, dishes, logRatings, mealPlans, members } from '~/db/schema'
import { type Ingredient, readIngredients } from '~/lib/ingredients'

// archived は外したメンバー。名前は過去の★と作った人の表示に使うので、外しても読む
export type Member = { id: string; name: string; archived: boolean }

export type LogEntry = {
  id: string
  dishId: string
  dishName: string
  referenceUrl: string | null
  cookedOn: string
  comment: string | null
  photoKey: string | null
  ratings: { memberId: string; rating: number }[]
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

function groupBy<T extends { logId: string }, V>(rows: T[], pick: (row: T) => V) {
  const byLog = new Map<string, V[]>()
  for (const row of rows) {
    const list = byLog.get(row.logId) ?? []
    list.push(pick(row))
    byLog.set(row.logId, list)
  }
  return byLog
}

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
    })
    .from(cookLogs)
    .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
    .where(inHousehold)
    .orderBy(desc(cookLogs.cookedOn), desc(cookLogs.createdAt))
  if (logs.length === 0) return []

  const [ratings, cooks] = await Promise.all([
    db
      .select({ logId: logRatings.logId, memberId: logRatings.memberId, rating: logRatings.rating })
      .from(logRatings)
      .innerJoin(cookLogs, eq(cookLogs.id, logRatings.logId))
      .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
      .innerJoin(members, eq(members.id, logRatings.memberId))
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
  const ratingsByLog = groupBy(ratings, ({ memberId, rating }) => ({ memberId, rating }))
  const cooksByLog = groupBy(cooks, (c) => c.memberId)
  return logs.map((log) => ({
    ...log,
    ratings: ratingsByLog.get(log.id) ?? [],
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
  avgRating: sql<
    number | null
  >`(select avg(r.rating) from log_ratings r join cook_logs l on l.id = r.log_id where l.dish_id = dishes.id)`,
  // その料理に出す写真。作った記録の一番新しい写真、無ければ料理の写真
  photoKey: sql<
    string | null
  >`coalesce((select l.photo_key from cook_logs l where l.dish_id = dishes.id and l.photo_key is not null order by l.cooked_on desc, l.created_at desc limit 1), dishes.photo_key)`,
}

// その料理のいちばん近い、まだ作っていない予定の日(from 以降)
export const nextPlannedOn = (from: string) =>
  sql<
    string | null
  >`(select min(p.planned_on) from meal_plans p where p.dish_id = dishes.id and p.cook_log_id is null and p.planned_on >= ${from})`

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

// この予定の材料からだけ足した品目(いくつかの料理の材料を合計した品目は入れない)
export const itemsOnlyFrom = (planId: SQL | string) =>
  sql`(select sp.item_id from shopping_item_plans sp where sp.meal_plan_id = ${planId} and not exists (select 1 from shopping_item_plans o where o.item_id = sp.item_id and o.meal_plan_id <> sp.meal_plan_id))`

export type PlanEntry = {
  id: string
  dishId: string
  dishName: string
  plannedOn: string
  note: string | null
  servings: number
  cookLogId: string | null
  listedAt: number | null
  createdAt: number
  referenceUrl: string | null
  dishServings: number
  ingredients: Ingredient[]
  photoKey: string | null
  // この予定の材料からだけ足した、まだ買っていない物の数(予定をやめるときに一緒に消せる物)
  openItems: number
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
      cookLogId: mealPlans.cookLogId,
      listedAt: mealPlans.listedAt,
      createdAt: mealPlans.createdAt,
      referenceUrl: dishes.referenceUrl,
      dishServings: dishes.servings,
      ingredients: dishes.ingredients,
      photoKey: dishStats.photoKey,
      openItems: sql<number>`(select count(*) from shopping_items s where s.checked_at is null and s.id in ${itemsOnlyFrom(sql`${mealPlans.id}`)})`,
    })
    .from(mealPlans)
    .innerJoin(dishes, eq(dishes.id, mealPlans.dishId))
    .where(and(eq(mealPlans.householdId, householdId), where))
    .orderBy(asc(mealPlans.plannedOn), asc(mealPlans.createdAt))
  return rows.map((row) => ({ ...row, ingredients: readIngredients(row.ingredients) }))
}

// D1 は1つの文に渡せる値が100個まで。複数行の insert は、1行の列の数から割った行数ずつに分ける
const D1_MAX_PARAMS = 100

export function chunkRows<T extends Record<string, unknown>>(rows: T[]): T[][] {
  const columns = Math.max(1, ...rows.map((r) => Object.keys(r).length))
  const size = Math.max(1, Math.floor(D1_MAX_PARAMS / columns))
  return Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size))
}
