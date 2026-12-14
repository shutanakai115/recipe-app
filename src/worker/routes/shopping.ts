import { and, asc, eq, gte, inArray, isNotNull, isNull, lte } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { dishes, mealPlans, shoppingItemPlans, shoppingItems } from '~/db/schema'
import { addDays, isIsoDate, todayInJapan } from '~/lib/dates'
import {
  type AddItemsInput,
  type ItemSource,
  type Mark,
  parseAddItems,
  parseMarks,
  resolveMark,
} from '~/lib/shopping'
import { type AddDraftInput, DRAFT_DAYS, draftLines, isUnlisted, parseDraftInput } from '~/lib/shopping-draft'
import { listPlans } from '../queries'
import { type AppEnv, jsonBody, requireSession } from '../session'

// 家で1つの買い物リスト
export const shoppingRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/', async (c) => {
    const { householdId } = c.var.auth
    const db = getDb()
    const [items, links] = await Promise.all([
      db
        .select({
          id: shoppingItems.id,
          text: shoppingItems.text,
          amount: shoppingItems.amount,
          unit: shoppingItems.unit,
          checkedAt: shoppingItems.checkedAt,
          createdAt: shoppingItems.createdAt,
          updatedAt: shoppingItems.updatedAt,
        })
        .from(shoppingItems)
        .where(eq(shoppingItems.householdId, householdId)),
      db
        .select({
          itemId: shoppingItemPlans.itemId,
          planId: mealPlans.id,
          dishId: mealPlans.dishId,
          dishName: dishes.name,
          plannedOn: mealPlans.plannedOn,
        })
        .from(shoppingItemPlans)
        .innerJoin(shoppingItems, eq(shoppingItems.id, shoppingItemPlans.itemId))
        .innerJoin(mealPlans, eq(mealPlans.id, shoppingItemPlans.mealPlanId))
        .innerJoin(dishes, eq(dishes.id, mealPlans.dishId))
        .where(eq(shoppingItems.householdId, householdId))
        .orderBy(asc(mealPlans.plannedOn), asc(mealPlans.createdAt)),
    ])
    const sources = new Map<string, ItemSource[]>()
    for (const { itemId, ...source } of links) sources.set(itemId, [...(sources.get(itemId) ?? []), source])
    return c.json({ items: items.map((item) => ({ ...item, sources: sources.get(item.id) ?? [] })) }, 200)
  })
  // 手で足す。文字だけで、どの料理にも付かない(「その他」に入る)
  .post('/', jsonBody<AddItemsInput, { texts: string[] }>(parseAddItems), async (c) => {
    const { texts } = c.req.valid('json')
    const { householdId } = c.var.auth
    const now = Date.now()
    await getDb()
      .insert(shoppingItems)
      .values(
        texts.map((text, i) => ({
          id: crypto.randomUUID(),
          householdId,
          text,
          createdAt: now + i,
          updatedAt: now,
        })),
      )
    return c.json({ ok: true as const }, 200)
  })
  // 「買い物リストを作る」の中身。from〜to(両端を含む)のまだ作っていない予定と、その料理の材料。
  // 行の計算(人数分・合計)は画面で src/lib/shopping-draft.ts の同じ関数を使う
  .get(
    '/draft',
    validator('query', (query) => {
      const from = isIsoDate(query.from) ? query.from : todayInJapan()
      const to = isIsoDate(query.to) && query.to >= from ? query.to : addDays(from, DRAFT_DAYS - 1)
      return { from, to }
    }),
    async (c) => {
      const { from, to } = c.req.valid('query')
      const plans = await listPlans(
        getDb(),
        c.var.auth.householdId,
        and(gte(mealPlans.plannedOn, from), lte(mealPlans.plannedOn, to), isNull(mealPlans.cookLogId)),
      )
      return c.json({ from, to, plans }, 200)
    },
  )
  // 選んだ予定の材料を足す。量はここで計算し直し、外した行(skip の key)は足さない。
  // 材料のある予定に「足した」印を付け、もう印のある予定(もう一人が先に足した予定など)は飛ばす
  .post('/draft', jsonBody<AddDraftInput, AddDraftInput>(parseDraftInput), async (c) => {
    const { planIds, skip } = c.req.valid('json')
    const { householdId } = c.var.auth
    const db = getDb()
    const open = (await listPlans(db, householdId, inArray(mealPlans.id, planIds))).filter(
      (p) => isUnlisted(p) && p.ingredients.length > 0,
    )
    if (open.length === 0) return c.json({ ok: true as const, added: 0, plans: 0 }, 200)
    const skipped = new Set(skip)
    const lines = draftLines(open).filter((line) => !skipped.has(line.key))

    const now = Date.now()
    const items = lines.map((line, i) => ({ id: crypto.randomUUID(), line, createdAt: now + i }))
    const links = items.flatMap(({ id, line }) => line.sources.map((s) => ({ itemId: id, mealPlanId: s.planId })))
    await db.batch([
      db
        .update(mealPlans)
        .set({ listedAt: now })
        .where(
          and(
            eq(mealPlans.householdId, householdId),
            inArray(
              mealPlans.id,
              open.map((p) => p.id),
            ),
            isNull(mealPlans.listedAt),
          ),
        ),
      ...(items.length > 0
        ? [
            db.insert(shoppingItems).values(
              items.map(({ id, line, createdAt }) => ({
                id,
                householdId,
                text: line.name,
                amount: line.amount,
                unit: line.unit,
                createdAt,
                updatedAt: now,
              })),
            ),
          ]
        : []),
      ...(links.length > 0 ? [db.insert(shoppingItemPlans).values(links)] : []),
    ])
    return c.json({ ok: true as const, added: items.length, plans: open.length }, 200)
  })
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
