import { and, eq, gte, inArray, isNull, lt } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { cookLogCooks, cookLogs, logRatings, mealPlans, members } from '~/db/schema'
import { isMonth, monthOf, monthRange } from '~/lib/calendar'
import { todayInJapan } from '~/lib/dates'
import { type SaveLogInput, type ValidLog, validateLogInput } from '~/lib/log-input'
import { deletePhotoObjects, photoForm, putPhoto } from '../photos'
import { listLogs, listMembers, listPlans, logInHousehold } from '../queries'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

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
      const [memberList, logs, plans] = await Promise.all([
        listMembers(db, householdId),
        listLogs(db, householdId, and(gte(cookLogs.cookedOn, from), lt(cookLogs.cookedOn, to))),
        // 作った予定は記録の方で出すので、まだ作っていない予定だけ
        listPlans(
          db,
          householdId,
          and(gte(mealPlans.plannedOn, from), lt(mealPlans.plannedOn, to), isNull(mealPlans.cookLogId)),
        ),
      ])
      return c.json({ month, members: memberList, logs, plans }, 200)
    },
  )

export const logRoutes = new Hono<AppEnv>()
  .use(requireSession)
  // 予定の「作った」から記録する。料理と日付は予定のもの
  .post('/', jsonBody<SaveLogInput, ValidLog>(validateLogInput), async (c) => {
    const log = c.req.valid('json')
    const { householdId } = c.var.auth
    const db = getDb()

    // ★と作った人は、外していないこの家のメンバーだけ
    const memberIds = [...new Set([...log.ratings.map((r) => r.memberId), ...log.cooks])]
    const [owned, [plan]] = await Promise.all([
      db
        .select({ id: members.id })
        .from(members)
        .where(
          and(
            eq(members.householdId, householdId),
            inArray(members.id, memberIds),
            isNull(members.archivedAt),
          ),
        ),
      db
        .select({ dishId: mealPlans.dishId, plannedOn: mealPlans.plannedOn, cookLogId: mealPlans.cookLogId })
        .from(mealPlans)
        .where(and(eq(mealPlans.id, log.planId), eq(mealPlans.householdId, householdId))),
    ])
    if (owned.length !== memberIds.length) return fail(c, 400, 'メンバーが見つかりません')
    if (!plan) return fail(c, 404, '予定が見つかりません')
    if (plan.cookLogId) return fail(c, 409, 'この予定はもう記録してあります')

    const logId = crypto.randomUUID()
    // 記録・★・作った人・予定との結び付けを1つのバッチ(= 1トランザクション)で書く
    await db.batch([
      db.insert(cookLogs).values({ id: logId, dishId: plan.dishId, cookedOn: plan.plannedOn, comment: log.comment }),
      db.insert(logRatings).values(log.ratings.map((r) => ({ logId, ...r }))),
      ...(log.cooks.length > 0
        ? [db.insert(cookLogCooks).values(log.cooks.map((memberId) => ({ logId, memberId })))]
        : []),
      db
        .update(mealPlans)
        .set({ cookLogId: logId })
        .where(and(eq(mealPlans.id, log.planId), eq(mealPlans.householdId, householdId), isNull(mealPlans.cookLogId))),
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
  .post('/:id/photo', photoForm, async (c) => {
    const { householdId } = c.var.auth
    const logId = c.req.param('id')
    const { full, thumb } = c.req.valid('form')
    const db = getDb()
    const where = logInHousehold(db, householdId, logId)
    const [log] = await db.select({ id: cookLogs.id }).from(cookLogs).where(where)
    if (!log) return fail(c, 404, LOG_NOT_FOUND)

    const photoKey = await putPhoto(householdId, logId, full, thumb)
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
