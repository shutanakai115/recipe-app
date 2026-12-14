import { and, eq, inArray, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { batchSql, getDb } from '~/db/client'
import { mealPlans, shoppingItems, shoppingMarks } from '~/db/schema'
import { todayInJapan } from '~/lib/dates'
import {
  type AddItemsInput,
  type Mark,
  type ManualItem,
  type MarkRow,
  parseAddItems,
  parseMarkId,
  parseMarks,
  planPortions,
  portionMarkId,
} from '~/lib/shopping'
import { D1_MAX_PARAMS, chunkRows, listPlans, openPlansFrom } from '../queries'
import { type AppEnv, jsonBody, requireSession } from '../session'

type ItemMark = { itemId: string; state: Mark['state']; at: number }
type PortionMark = { planId: string; key: string; state: Mark['state']; at: number }

function splitMarks(marks: Mark[]) {
  const items: ItemMark[] = []
  const portions: PortionMark[] = []
  for (const mark of marks) {
    const target = parseMarkId(mark.id)
    if (target?.kind === 'item') items.push({ itemId: target.itemId, state: mark.state, at: mark.at })
    if (target?.kind === 'plan') portions.push({ planId: target.planId, key: target.key, state: mark.state, at: mark.at })
  }
  return { items, portions }
}

// 1つの文に渡せる値は100個まで(D1)。家の id の1個を残して、1行の値の数で割った行数ずつに分ける
const rowsPerStatement = (columns: number) => Math.floor((D1_MAX_PARAMS - 1) / columns)

const chunk = <T,>(rows: T[], size: number) =>
  Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size))

const values = (rows: unknown[][]) => sql.join(rows.map((row) => sql`(${sql.join(row.map((v) => sql`${v}`), sql`, `)})`), sql`, `)

// 手で足した物の印。行より新しい印だけ当てる(消えた品目への印は何にも当たらない)
const updateItems = (householdId: string, rows: ItemMark[]) =>
  sql`update shopping_items set state = v.column2, updated_at = v.column3
    from (values ${values(rows.map((r) => [r.itemId, r.state, r.at]))}) as v
    where shopping_items.id = v.column1 and shopping_items.household_id = ${householdId} and v.column3 > shopping_items.updated_at`

// 予定の材料の印。この家の予定の分だけを書き、前の印より新しいときだけ上書きする(消えた予定への印は何にも当たらない)
const upsertPortions = (householdId: string, rows: PortionMark[]) =>
  sql`insert into shopping_marks (meal_plan_id, ingredient_key, state, updated_at)
    select v.column1, v.column2, v.column3, v.column4
    from (values ${values(rows.map((r) => [r.planId, r.key, r.state, r.at]))}) as v
    join meal_plans p on p.id = v.column1
    where p.household_id = ${householdId}
    on conflict (meal_plan_id, ingredient_key) do update set state = excluded.state, updated_at = excluded.updated_at
    where excluded.updated_at > shopping_marks.updated_at`

// 家で1つの買い物リスト。予定の材料は今日以降のまだ作っていない予定から毎回計算し、印だけを shopping_marks から重ねる
export const shoppingRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/', async (c) => {
    const { householdId } = c.var.auth
    const today = todayInJapan()
    const db = getDb()
    const [items, plans, marks] = await Promise.all([
      db
        .select({
          id: shoppingItems.id,
          text: shoppingItems.text,
          amount: shoppingItems.amount,
          unit: shoppingItems.unit,
          state: shoppingItems.state,
          createdAt: shoppingItems.createdAt,
          updatedAt: shoppingItems.updatedAt,
        })
        .from(shoppingItems)
        .where(eq(shoppingItems.householdId, householdId)),
      listPlans(db, householdId, openPlansFrom(today)),
      db
        .select({
          planId: shoppingMarks.mealPlanId,
          key: shoppingMarks.ingredientKey,
          state: shoppingMarks.state,
          updatedAt: shoppingMarks.updatedAt,
        })
        .from(shoppingMarks)
        .innerJoin(mealPlans, eq(mealPlans.id, shoppingMarks.mealPlanId))
        .where(and(eq(mealPlans.householdId, householdId), openPlansFrom(today))),
    ])
    const markRows = new Map<string, MarkRow>(
      marks.map((m) => [portionMarkId(m.planId, m.key), { state: m.state, updatedAt: m.updatedAt }]),
    )
    const manual: ManualItem[] = items.map((item) => ({ ...item, state: item.state ?? null }))
    return c.json({ today, items: manual, portions: planPortions(plans, markRows) }, 200)
  })
  // 手で足す。文字だけで、どの料理にも付かない(「その他」に入る)
  .post('/', jsonBody<AddItemsInput, { texts: string[] }>(parseAddItems), async (c) => {
    const { texts } = c.req.valid('json')
    const { householdId } = c.var.auth
    const now = Date.now()
    const rows = texts.map((text, i) => ({
      id: crypto.randomUUID(),
      householdId,
      text,
      createdAt: now + i,
      updatedAt: now,
    }))
    const db = getDb()
    const [first, ...rest] = chunkRows(rows).map((chunk) => db.insert(shoppingItems).values(chunk))
    if (first) await db.batch([first, ...rest])
    return c.json({ ok: true as const }, 200)
  })
  // 印を付ける・外す。端末に貯めた印をまとめて受け取り、前の印より新しい印だけ当てる。
  // 1つの文の値が100個を超えないよう、印は文ごとに分けて1つのバッチ(= 1トランザクション)で書く
  .post(
    '/marks',
    jsonBody<{ marks: Mark[] }, Mark[]>((raw) => parseMarks(raw, Date.now())),
    async (c) => {
      const { householdId } = c.var.auth
      const { items, portions } = splitMarks(c.req.valid('json'))
      const statements = [
        ...chunk(items, rowsPerStatement(3)).map((rows) => updateItems(householdId, rows)),
        ...chunk(portions, rowsPerStatement(4)).map((rows) => upsertPortions(householdId, rows)),
      ]
      if (statements.length > 0) await batchSql(statements)
      return c.json({ ok: true as const }, 200)
    },
  )
  // 買った物を消す。手で足した物は行ごと消し、予定の材料の分は買った物から外す(予定が残っている間、まだ買っていない物には戻らない)
  .delete('/checked', async (c) => {
    const { householdId } = c.var.auth
    const db = getDb()
    await db.batch([
      db.delete(shoppingItems).where(and(eq(shoppingItems.householdId, householdId), eq(shoppingItems.state, 'bought'))),
      db
        .update(shoppingMarks)
        .set({ state: 'cleared', updatedAt: Date.now() })
        .where(
          and(
            eq(shoppingMarks.state, 'bought'),
            inArray(
              shoppingMarks.mealPlanId,
              db.select({ id: mealPlans.id }).from(mealPlans).where(eq(mealPlans.householdId, householdId)),
            ),
          ),
        ),
    ])
    return c.json({ ok: true as const }, 200)
  })
