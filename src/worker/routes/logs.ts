import { and, eq, gte, isNull, lt } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { cookLogs, logComments, logReactions, mealPlans, meals } from '~/db/schema'
import { isMonth, monthOf, monthRange } from '~/lib/calendar'
import { todayInJapan } from '~/lib/dates'
import { type ReactionInput, type ValidReaction, parseReaction } from '~/lib/log-input'
import { deletePhotoObjects, photoForm, putPhoto } from '../photos'
import { deleteEmptyMeals, listLogs, listMeals, listMembers, listPlans, logInHousehold, ownsTags } from '../queries'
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
      const [memberList, logs, plans, mealList] = await Promise.all([
        listMembers(db, householdId),
        listLogs(db, householdId, and(gte(cookLogs.cookedOn, from), lt(cookLogs.cookedOn, to))),
        // 記録のある予定は記録の方で出すので、記録の無い予定だけ(まだ決まっていない・作らなかった・別の料理を作って記録しなかった)
        listPlans(
          db,
          householdId,
          and(gte(mealPlans.plannedOn, from), lt(mealPlans.plannedOn, to), isNull(mealPlans.cookLogId)),
        ),
        listMeals(db, householdId, and(gte(meals.eatenOn, from), lt(meals.eatenOn, to))),
      ])
      return c.json({ month, members: memberList, logs, plans, meals: mealList }, 200)
    },
  )

export const logRoutes = new Hono<AppEnv>()
  .use(requireSession)
  // この端末の人の反応(タグとコメント)を付け直す。相手の反応はそのまま。どちらも空なら自分の反応を外す
  .put('/:id/reaction', jsonBody<ReactionInput, ValidReaction>(parseReaction), async (c) => {
    const { tagIds, comment } = c.req.valid('json')
    const { householdId, memberId } = c.var.auth
    const logId = c.req.param('id')
    const db = getDb()
    const [[log], tagsOk] = await Promise.all([
      db.select({ id: cookLogs.id }).from(cookLogs).where(logInHousehold(db, householdId, logId)),
      ownsTags(db, householdId, 'reaction', tagIds),
    ])
    if (!log) return fail(c, 404, LOG_NOT_FOUND)
    if (!tagsOk) return fail(c, 400, 'タグが見つかりません')
    const mine = (table: typeof logReactions | typeof logComments) =>
      and(eq(table.logId, logId), eq(table.memberId, memberId))
    await db.batch([
      db.delete(logReactions).where(mine(logReactions)),
      db.delete(logComments).where(mine(logComments)),
      ...(tagIds.length > 0
        ? [db.insert(logReactions).values(tagIds.map((tagId) => ({ logId, memberId, tagId })))]
        : []),
      ...(comment ? [db.insert(logComments).values({ logId, memberId, comment, updatedAt: Date.now() })] : []),
    ])
    return c.json({ ok: true as const }, 200)
  })
  // 記録を消すと、結んだ予定はまだ状態の決まっていない予定に戻る。食事の記録が無くなれば、食事(いただきます)も消す
  .delete('/:id', async (c) => {
    const db = getDb()
    const where = logInHousehold(db, c.var.auth.householdId, c.req.param('id'))
    const [photos] = await db.batch([
      db.select({ photoKey: cookLogs.photoKey }).from(cookLogs).where(where),
      db
        .update(mealPlans)
        .set({ outcome: null })
        .where(and(eq(mealPlans.householdId, c.var.auth.householdId), eq(mealPlans.cookLogId, c.req.param('id')))),
      db.delete(cookLogs).where(where),
      deleteEmptyMeals(db, c.var.auth.householdId),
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
