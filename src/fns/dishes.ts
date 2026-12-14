import { notFound } from '@tanstack/solid-router'
import { createServerFn } from '@tanstack/solid-start'
import { and, eq, isNotNull, ne, or, sql } from 'drizzle-orm'
import { getDb } from '~/db/client'
import { cookLogs, dishes, logRatings } from '~/db/schema'
import {
  type DishesSearch,
  type MemberAverage,
  ingredientsFromJson,
  likePattern,
  parseDishesSearch,
  rankDishes,
} from '~/lib/dishes'
import { type Validation, parseDishName, parseIngredients, parseReferenceUrl } from '~/lib/log-input'
import { householdMiddleware } from '~/server/middleware'
import { deletePhotoObjects } from '~/server/photos'
import { activeOnly, listLogs, listMembers } from '~/server/queries'

// 相関サブクエリ。drizzle は単一表の列を表名なしで出すので、外側の dishes.id は文字で書く
const logCount = sql<number>`(select count(*) from cook_logs l where l.dish_id = dishes.id)`
const lastCookedOn = sql<
  string | null
>`(select max(l.cooked_on) from cook_logs l where l.dish_id = dishes.id)`
// その料理で一番新しい写真(一覧のカードのサムネイル)
const latestPhotoKey = sql<
  string | null
>`(select l.photo_key from cook_logs l where l.dish_id = dishes.id and l.photo_key is not null order by l.cooked_on desc, l.created_at desc limit 1)`
const avgRating = sql<
  number | null
>`(select avg(r.rating) from log_ratings r join cook_logs l on l.id = r.log_id where l.dish_id = dishes.id)`

async function memberAveragesByDish(householdId: string) {
  const rows = await getDb()
    .select({
      dishId: cookLogs.dishId,
      memberId: logRatings.memberId,
      avg: sql<number>`avg(${logRatings.rating})`,
    })
    .from(logRatings)
    .innerJoin(cookLogs, eq(cookLogs.id, logRatings.logId))
    .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
    .where(eq(dishes.householdId, householdId))
    .groupBy(cookLogs.dishId, logRatings.memberId)
  const byDish = new Map<string, MemberAverage[]>()
  for (const { dishId, memberId, avg } of rows) {
    const list = byDish.get(dishId) ?? []
    list.push({ memberId, avg })
    byDish.set(dishId, list)
  }
  return byDish
}

export const listDishes = createServerFn({ method: 'GET' })
  .middleware([householdMiddleware])
  .validator((data: DishesSearch) => parseDishesSearch(data))
  .handler(async ({ data, context }) => {
    const { householdId } = context
    const db = getDb()
    const pattern = data.q ? likePattern(data.q) : null
    const [memberList, rows, averages] = await Promise.all([
      listMembers(db, householdId),
      db
        .select({
          id: dishes.id,
          name: dishes.name,
          referenceUrl: dishes.referenceUrl,
          count: logCount,
          lastCookedOn,
          avgRating,
          photoKey: latestPhotoKey,
        })
        .from(dishes)
        .where(
          and(
            eq(dishes.householdId, householdId),
            pattern
              ? or(
                  sql`${dishes.name} like ${pattern} escape '\\'`,
                  sql`${dishes.ingredients} like ${pattern} escape '\\'`,
                )
              : undefined,
          ),
        ),
      memberAveragesByDish(householdId),
    ])
    // 一覧のメンバー別平均は外していないメンバーだけ。全体の平均には外したメンバーの★も入る
    const active = activeOnly(memberList)
    const activeIds = new Set(active.map((m) => m.id))
    const summaries = rows.map((r) => ({
      ...r,
      memberAverages: (averages.get(r.id) ?? []).filter((m) => activeIds.has(m.memberId)),
    }))
    return { members: active, dishes: rankDishes(summaries, data) }
  })

async function findDish(householdId: string, id: string) {
  const [dish] = await getDb()
    .select({
      id: dishes.id,
      name: dishes.name,
      referenceUrl: dishes.referenceUrl,
      ingredients: dishes.ingredients,
      memo: dishes.memo,
      count: logCount,
      lastCookedOn,
      avgRating,
    })
    .from(dishes)
    .where(and(eq(dishes.id, id), eq(dishes.householdId, householdId)))
  // 他の家の料理も「無い」と同じ扱いにする
  if (!dish) throw notFound()
  return { ...dish, ingredients: ingredientsFromJson(dish.ingredients) }
}

export const getDish = createServerFn({ method: 'GET' })
  .middleware([householdMiddleware])
  .validator((data: { id: string }) => ({ id: String(data.id) }))
  .handler(async ({ data, context }) => {
    const { householdId } = context
    const db = getDb()
    const [dish, memberList, logs, averages] = await Promise.all([
      findDish(householdId, data.id),
      listMembers(db, householdId),
      listLogs(db, householdId, eq(cookLogs.dishId, data.id)),
      memberAveragesByDish(householdId),
    ])
    return {
      dish: { ...dish, memberAverages: averages.get(dish.id) ?? [] },
      members: memberList,
      logs,
    }
  })

export type UpdateDishInput = {
  id: string
  name: string
  referenceUrl: string
  ingredients: string[]
  memo: string
}

export const updateDish = createServerFn({ method: 'POST' })
  .middleware([householdMiddleware])
  .validator((data: UpdateDishInput) => data)
  .handler(async ({ data, context }): Promise<Validation<null>> => {
    const { householdId } = context
    const name = parseDishName(data.name)
    if (!name.ok) return name
    const url = parseReferenceUrl(data.referenceUrl)
    if (!url.ok) return url
    await findDish(householdId, String(data.id))

    const db = getDb()
    const [clash] = await db
      .select({ id: dishes.id })
      .from(dishes)
      .where(
        and(
          eq(dishes.householdId, householdId),
          eq(dishes.name, name.value),
          ne(dishes.id, String(data.id)),
        ),
      )
    if (clash) return { ok: false, error: '同じ名前の料理がもうあります' }

    const memo = typeof data.memo === 'string' ? data.memo.trim() : ''
    await db
      .update(dishes)
      .set({
        name: name.value,
        referenceUrl: url.value,
        ingredients: JSON.stringify(parseIngredients(data.ingredients)),
        memo: memo || null,
      })
      .where(and(eq(dishes.id, String(data.id)), eq(dishes.householdId, householdId)))
    return { ok: true, value: null }
  })

export const deleteDish = createServerFn({ method: 'POST' })
  .middleware([householdMiddleware])
  .validator((data: { id: string }) => ({ id: String(data.id) }))
  .handler(async ({ data, context }) => {
    const db = getDb()
    const owned = and(eq(dishes.id, data.id), eq(dishes.householdId, context.householdId))
    // 記録の行は料理と一緒に消える(CASCADE)ので、写真のキーは同じバッチで先に読んでおく
    const [photos] = await db.batch([
      db
        .select({ photoKey: cookLogs.photoKey })
        .from(cookLogs)
        .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
        .where(and(owned, isNotNull(cookLogs.photoKey))),
      db.delete(dishes).where(owned),
    ])
    await deletePhotoObjects(photos.map((p) => p.photoKey))
    return { ok: true as const }
  })
