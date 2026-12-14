import { and, asc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { cookLogCooks, cookLogs, dishes, logRatings, members } from '~/db/schema'
import { isMonth, monthOf, monthRange } from '~/lib/calendar'
import { isIsoDate, todayInJapan } from '~/lib/dates'
import { ingredientsFromJson } from '~/lib/dishes'
import { validateLogInput } from '~/lib/log-input'
import { MAX_PHOTO_BYTES, MAX_THUMB_BYTES } from '~/lib/photos'
import { deletePhotoObjects, putPhoto, readJpeg } from '../photos'
import { listLogs, listMembers, logInHousehold } from '../queries'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

export type DishOption = {
  id: string
  name: string
  referenceUrl: string | null
  ingredients: string[]
}

// 記録画面。料理の候補と、その日の記録
export const recordRoutes = new Hono<AppEnv>().use(requireSession).get(
    '/',
    validator('query', (query) => ({ date: isIsoDate(query.date) ? query.date : undefined })),
    async (c) => {
      const { date } = c.req.valid('query')
      const { householdId } = c.var.auth
      const db = getDb()
      const [memberList, dishRows, dayLogs] = await Promise.all([
        listMembers(db, householdId),
        db
          .select({
            id: dishes.id,
            name: dishes.name,
            referenceUrl: dishes.referenceUrl,
            ingredients: dishes.ingredients,
          })
          .from(dishes)
          .where(eq(dishes.householdId, householdId))
          .orderBy(asc(dishes.name)),
        date ? listLogs(db, householdId, eq(cookLogs.cookedOn, date)) : [],
      ])
      const dishOptions: DishOption[] = dishRows.map((d) => ({
        ...d,
        ingredients: ingredientsFromJson(d.ingredients),
      }))
      return c.json({ members: memberList, dishes: dishOptions, dayLogs }, 200)
    },
  )

export const dayRoutes = new Hono<AppEnv>().use(requireSession).get(
    '/',
    validator('query', (query) => ({
      month: isMonth(query.month) ? query.month : monthOf(todayInJapan()),
    })),
    async (c) => {
      const { month } = c.req.valid('query')
      const { householdId } = c.var.auth
      const db = getDb()
      const { from, to } = monthRange(month)
      const [memberList, logs] = await Promise.all([
        listMembers(db, householdId),
        listLogs(db, householdId, and(gte(cookLogs.cookedOn, from), lt(cookLogs.cookedOn, to))),
      ])
      return c.json({ month, members: memberList, logs }, 200)
    },
  )

export const logRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .post('/', jsonBody(validateLogInput), async (c) => {
    const log = c.req.valid('json')
    const { householdId } = c.var.auth
    const db = getDb()

    // ★と作った人は、外していないこの家のメンバーだけ
    const memberIds = [...new Set([...log.ratings.map((r) => r.memberId), ...log.cooks])]
    const owned = await db
      .select({ id: members.id })
      .from(members)
      .where(
        and(
          eq(members.householdId, householdId),
          inArray(members.id, memberIds),
          isNull(members.archivedAt),
        ),
      )
    if (owned.length !== memberIds.length) return fail(c, 400, 'メンバーが見つかりません')

    const logId = crypto.randomUUID()
    // 料理の upsert・記録・★・作った人を1つのバッチ(= 1トランザクション)で書く。
    // 既存の料理は、リンクと材料が入力されていればそれで書き換え、空なら今の値を残す
    await db.batch([
      db
        .insert(dishes)
        .values({
          id: crypto.randomUUID(),
          householdId,
          name: log.name,
          referenceUrl: log.referenceUrl,
          ingredients: JSON.stringify(log.ingredients),
        })
        .onConflictDoUpdate({
          target: [dishes.householdId, dishes.name],
          set: {
            referenceUrl: sql`coalesce(excluded.reference_url, ${dishes.referenceUrl})`,
            ingredients: sql`case when excluded.ingredients = '[]' then ${dishes.ingredients} else excluded.ingredients end`,
          },
        }),
      db.insert(cookLogs).values({
        id: logId,
        dishId: sql`(select id from dishes where household_id = ${householdId} and name = ${log.name})`,
        cookedOn: log.cookedOn,
        comment: log.comment,
      }),
      db.insert(logRatings).values(log.ratings.map((r) => ({ logId, ...r }))),
      ...(log.cooks.length > 0
        ? [db.insert(cookLogCooks).values(log.cooks.map((memberId) => ({ logId, memberId })))]
        : []),
    ])
    return c.json({ ok: true as const, logId }, 200)
  })
  .delete('/:id', async (c) => {
    const db = getDb()
    const where = logInHousehold(db, c.var.auth.householdId, c.req.param('id'))
    const [photos] = await db.batch([
      db.select({ photoKey: cookLogs.photoKey }).from(cookLogs).where(where),
      db.delete(cookLogs).where(where),
    ])
    await deletePhotoObjects(photos.map((p) => p.photoKey))
    return c.json({ ok: true as const }, 200)
  })
  // 写真を付ける・差し替える。multipart の photo(本体)と thumb(サムネイル)
  .post('/:id/photo', async (c) => {
    const { householdId } = c.var.auth
    const logId = c.req.param('id')
    const db = getDb()
    const where = logInHousehold(db, householdId, logId)
    const [log] = await db.select({ id: cookLogs.id }).from(cookLogs).where(where)
    if (!log) return fail(c, 404, LOG_NOT_FOUND)

    const form = await c.req.formData().catch(() => null)
    const full = await readJpeg(form?.get('photo') ?? null, MAX_PHOTO_BYTES)
    if (!full.ok) return fail(c, 400, full.error)
    const thumb = await readJpeg(form?.get('thumb') ?? null, MAX_THUMB_BYTES)
    if (!thumb.ok) return fail(c, 400, thumb.error)

    const photoKey = await putPhoto(householdId, logId, full.value, thumb.value)
    // 前の写真の読み出しと差し替えを1つのバッチにして、同時に差し替えても前の写真を取りこぼさない
    const [before, updated] = await db.batch([
      db.select({ photoKey: cookLogs.photoKey }).from(cookLogs).where(where),
      db.update(cookLogs).set({ photoKey }).where(where).returning({ id: cookLogs.id }),
    ])
    if (updated.length === 0) {
      await deletePhotoObjects([photoKey])
      return fail(c, 404, LOG_NOT_FOUND)
    }
    await deletePhotoObjects([before[0]?.photoKey ?? null])
    return c.json({ ok: true as const, photoKey }, 200)
  })
  // 写真を外す(記録は残す)
  .delete('/:id/photo', async (c) => {
    const db = getDb()
    const where = logInHousehold(db, c.var.auth.householdId, c.req.param('id'))
    const [before, updated] = await db.batch([
      db.select({ photoKey: cookLogs.photoKey }).from(cookLogs).where(where),
      db.update(cookLogs).set({ photoKey: null }).where(where).returning({ id: cookLogs.id }),
    ])
    if (updated.length === 0) return fail(c, 404, LOG_NOT_FOUND)
    await deletePhotoObjects([before[0]?.photoKey ?? null])
    return c.json({ ok: true as const }, 200)
  })

const LOG_NOT_FOUND = '記録が見つかりません'
