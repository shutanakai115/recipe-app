import { and, eq, isNotNull, ne, or, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { cookLogs, dishes, logRatings } from '~/db/schema'
import {
  type MemberAverage,
  ingredientsFromJson,
  likePattern,
  parseDishesSearch,
  rankDishes,
} from '~/lib/dishes'
import {
  type Validation,
  parseDishName,
  parseIngredients,
  parseReferenceUrl,
} from '~/lib/log-input'
import { deletePhotoObjects } from '../photos'
import { activeOnly, listLogs, listMembers } from '../queries'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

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
const cookedBy = (memberId: string) =>
  sql`exists (select 1 from cook_log_cooks c join cook_logs l on l.id = c.log_id where l.dish_id = dishes.id and c.member_id = ${memberId})`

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
  return dish && { ...dish, ingredients: ingredientsFromJson(dish.ingredients) }
}

export type UpdateDish = {
  name: string
  referenceUrl: string | null
  ingredients: string[]
  memo: string | null
}

type UpdateDishRequest = { name: string; referenceUrl: string; ingredients: string[]; memo: string }

function parseUpdateDish(raw: unknown): Validation<UpdateDish> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const name = parseDishName(data.name)
  if (!name.ok) return name
  const url = parseReferenceUrl(data.referenceUrl)
  if (!url.ok) return url
  const memo = typeof data.memo === 'string' ? data.memo.trim() : ''
  return {
    ok: true,
    value: {
      name: name.value,
      referenceUrl: url.value,
      ingredients: parseIngredients(data.ingredients),
      memo: memo || null,
    },
  }
}

const NOT_FOUND = '料理が見つかりません'

export const dishRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get(
    '/',
    validator('query', (query) => parseDishesSearch(query)),
    async (c) => {
      const search = c.req.valid('query')
      const { householdId } = c.var.auth
      const db = getDb()
      const pattern = search.q ? likePattern(search.q) : null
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
              search.cook ? cookedBy(search.cook) : undefined,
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
      return c.json({ members: active, dishes: rankDishes(summaries, search) }, 200)
    },
  )
  .get('/:id', async (c) => {
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const db = getDb()
    const [dish, memberList, logs, averages] = await Promise.all([
      findDish(householdId, id),
      listMembers(db, householdId),
      listLogs(db, householdId, eq(cookLogs.dishId, id)),
      memberAveragesByDish(householdId),
    ])
    // 他の家の料理も「無い」と同じ扱いにする
    if (!dish) return fail(c, 404, NOT_FOUND)
    return c.json(
      { dish: { ...dish, memberAverages: averages.get(dish.id) ?? [] }, members: memberList, logs },
      200,
    )
  })
  .put('/:id', jsonBody<UpdateDishRequest, UpdateDish>(parseUpdateDish), async (c) => {
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const input = c.req.valid('json')
    if (!(await findDish(householdId, id))) return fail(c, 404, NOT_FOUND)

    const db = getDb()
    const [clash] = await db
      .select({ id: dishes.id })
      .from(dishes)
      .where(
        and(eq(dishes.householdId, householdId), eq(dishes.name, input.name), ne(dishes.id, id)),
      )
    if (clash) return fail(c, 409, '同じ名前の料理がもうあります')

    await db
      .update(dishes)
      .set({ ...input, ingredients: JSON.stringify(input.ingredients) })
      .where(and(eq(dishes.id, id), eq(dishes.householdId, householdId)))
    return c.json({ ok: true as const }, 200)
  })
  .delete('/:id', async (c) => {
    const db = getDb()
    const owned = and(eq(dishes.id, c.req.param('id')), eq(dishes.householdId, c.var.auth.householdId))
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
    return c.json({ ok: true as const }, 200)
  })
