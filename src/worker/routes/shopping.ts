import { and, eq, inArray, isNotNull } from 'drizzle-orm'
import { Hono } from 'hono'
import { getDb } from '~/db/client'
import { dishes, mealPlans, shoppingItems } from '~/db/schema'
import { type AddItemsInput, type Mark, parseAddItems, parseMarks, resolveMark } from '~/lib/shopping'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

// 家で1つの買い物リスト
export const shoppingRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/', async (c) => {
    const items = await getDb()
      .select({
        id: shoppingItems.id,
        text: shoppingItems.text,
        checkedAt: shoppingItems.checkedAt,
        createdAt: shoppingItems.createdAt,
        updatedAt: shoppingItems.updatedAt,
        mealPlanId: shoppingItems.mealPlanId,
        plannedOn: mealPlans.plannedOn,
        dishName: dishes.name,
      })
      .from(shoppingItems)
      .leftJoin(mealPlans, eq(mealPlans.id, shoppingItems.mealPlanId))
      .leftJoin(dishes, eq(dishes.id, mealPlans.dishId))
      .where(eq(shoppingItems.householdId, c.var.auth.householdId))
    return c.json({ items }, 200)
  })
  // 手で足す。mealPlanId を付ければその料理のまとまりに入る
  .post(
    '/',
    jsonBody<AddItemsInput, { texts: string[]; mealPlanId: string | null }>(parseAddItems),
    async (c) => {
      const { texts, mealPlanId } = c.req.valid('json')
      const { householdId } = c.var.auth
      const db = getDb()
      if (mealPlanId) {
        const [plan] = await db
          .select({ id: mealPlans.id })
          .from(mealPlans)
          .where(and(eq(mealPlans.id, mealPlanId), eq(mealPlans.householdId, householdId)))
        if (!plan) return fail(c, 404, '予定が見つかりません')
      }
      const now = Date.now()
      await db.insert(shoppingItems).values(
        texts.map((text, i) => ({
          id: crypto.randomUUID(),
          householdId,
          text,
          mealPlanId,
          createdAt: now + i,
          updatedAt: now,
        })),
      )
      return c.json({ ok: true as const }, 200)
    },
  )
  // 印を付ける・外す。端末に貯めた印をまとめて受け取り、行より新しい印だけ当てる。
  // 消えた品目(もう一人が「買った物を消す」で消した物など)への印は捨てる
  .post(
    '/marks',
    jsonBody<{ marks: Mark[] }, Mark[]>((raw) => parseMarks(raw, Date.now())),
    async (c) => {
      const marks = c.req.valid('json')
      const { householdId } = c.var.auth
      const db = getDb()
      if (marks.length === 0) return c.json({ ok: true as const, applied: 0 }, 200)
      const rows = await db
        .select({
          id: shoppingItems.id,
          checkedAt: shoppingItems.checkedAt,
          updatedAt: shoppingItems.updatedAt,
        })
        .from(shoppingItems)
        .where(
          and(
            eq(shoppingItems.householdId, householdId),
            inArray(
              shoppingItems.id,
              marks.map((m) => m.itemId),
            ),
          ),
        )
      const updates = marks.flatMap((mark) => {
        const row = rows.find((r) => r.id === mark.itemId)
        const next = row ? resolveMark(row, mark) : null
        if (!row || !next) return []
        // 読んでから書くまでに別の印が入っていたら、その印を残す(updated_at が変わっていれば当たらない)
        return [
          db
            .update(shoppingItems)
            .set(next)
            .where(
              and(
                eq(shoppingItems.id, row.id),
                eq(shoppingItems.householdId, householdId),
                eq(shoppingItems.updatedAt, row.updatedAt),
              ),
            ),
        ]
      })
      const [first, ...rest] = updates
      if (first) await db.batch([first, ...rest])
      return c.json({ ok: true as const, applied: updates.length }, 200)
    },
  )
  // 買った物を消す
  .delete('/checked', async (c) => {
    await getDb()
      .delete(shoppingItems)
      .where(and(eq(shoppingItems.householdId, c.var.auth.householdId), isNotNull(shoppingItems.checkedAt)))
    return c.json({ ok: true as const }, 200)
  })
