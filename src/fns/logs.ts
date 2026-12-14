import { createServerFn } from '@tanstack/solid-start'
import { and, asc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm'
import { getDb } from '~/db/client'
import { cookLogs, dishes, logRatings, members } from '~/db/schema'
import { isMonth, monthOf, monthRange } from '~/lib/calendar'
import { isIsoDate, todayInJapan } from '~/lib/dates'
import { ingredientsFromJson } from '~/lib/dishes'
import { type SaveLogInput, validateLogInput } from '~/lib/log-input'
import { householdMiddleware } from '~/server/middleware'
import { deletePhotoObjects } from '~/server/photos'
import { listLogs, listMembers, logInHousehold } from '~/server/queries'

export type DishOption = {
  id: string
  name: string
  referenceUrl: string | null
  ingredients: string[]
}

export const getRecordData = createServerFn({ method: 'GET' })
  .middleware([householdMiddleware])
  .validator((data: { date?: string }) => ({ date: isIsoDate(data.date) ? data.date : undefined }))
  .handler(async ({ data, context }) => {
    const db = getDb()
    const { householdId } = context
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
      data.date ? listLogs(db, householdId, eq(cookLogs.cookedOn, data.date)) : [],
    ])
    const dishOptions: DishOption[] = dishRows.map((d) => ({
      ...d,
      ingredients: ingredientsFromJson(d.ingredients),
    }))
    return { members: memberList, dishes: dishOptions, dayLogs }
  })

export type SaveLogResult = { ok: true; logId: string } | { ok: false; error: string }

export const saveLog = createServerFn({ method: 'POST' })
  .middleware([householdMiddleware])
  .validator((data: SaveLogInput) => data)
  .handler(async ({ data, context }): Promise<SaveLogResult> => {
    const parsed = validateLogInput(data)
    if (!parsed.ok) return parsed
    const log = parsed.value
    const { householdId } = context
    const db = getDb()

    const memberIds = log.ratings.map((r) => r.memberId)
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
    // 外したメンバーには新しい★を付けない
    if (owned.length !== memberIds.length) return { ok: false, error: 'メンバーが見つかりません' }

    const logId = crypto.randomUUID()
    const ingredientsJson = JSON.stringify(log.ingredients)
    // 料理の upsert・記録・★を1つのバッチ(= 1トランザクション)で書く。
    // 既存の料理は、リンクと材料が入力されていればそれで書き換え、空なら今の値を残す
    await db.batch([
      db
        .insert(dishes)
        .values({
          id: crypto.randomUUID(),
          householdId,
          name: log.name,
          referenceUrl: log.referenceUrl,
          ingredients: ingredientsJson,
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
    ])
    return { ok: true, logId }
  })

export const deleteLog = createServerFn({ method: 'POST' })
  .middleware([householdMiddleware])
  .validator((data: { logId: string }) => ({ logId: String(data.logId) }))
  .handler(async ({ data, context }) => {
    const db = getDb()
    const where = logInHousehold(db, context.householdId, data.logId)
    const [photos] = await db.batch([
      db.select({ photoKey: cookLogs.photoKey }).from(cookLogs).where(where),
      db.delete(cookLogs).where(where),
    ])
    await deletePhotoObjects(photos.map((p) => p.photoKey))
    return { ok: true as const }
  })

export const getMonthLogs = createServerFn({ method: 'GET' })
  .middleware([householdMiddleware])
  .validator((data: { month: string }) => ({
    month: isMonth(data?.month) ? data.month : monthOf(todayInJapan()),
  }))
  .handler(async ({ data, context }) => {
    const db = getDb()
    const { from, to } = monthRange(data.month)
    const [memberList, logs] = await Promise.all([
      listMembers(db, context.householdId),
      listLogs(db, context.householdId, and(gte(cookLogs.cookedOn, from), lt(cookLogs.cookedOn, to))),
    ])
    return { month: data.month, members: memberList, logs }
  })
