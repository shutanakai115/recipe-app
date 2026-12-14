import { weekDates, weekStart } from './calendar'
import { type Ingredient, lineKey, roundAmount, scaleAmount } from './ingredients'

export { lineKey }
import type { Validation } from './log-input'

// 買い物リスト = 今日以降の、まだ状態の決まっていない予定の材料(予定の人数 / 料理の人数 倍)を、名前と単位が同じものどうし合計した行
//   + 手で足した品目。
// 予定の材料は保存しない(予定から毎回計算する)。印だけを「どの予定の、どの材料の分か」ごとに持つ(shopping_marks)。
// 合計した行の印は、その内訳の印がそろっているかで決まる

export const ITEM_MAX = 100
export const ITEMS_PER_REQUEST = 50

// 印。null は「まだ買っていない」。cleared は「買った物を消す」で買った物から外した分(予定の材料だけ。手で足した物は行ごと消す)
export const MARK_STATES = ['bought', 'home'] as const
export type MarkState = (typeof MARK_STATES)[number] | null
export type StoredState = MarkState | 'cleared'

// 端末に貯めてから送る印。id は手で足した物なら i:<品目の id>、予定の材料なら p:<予定の id>:<材料の key>
export type Mark = { id: string; state: MarkState; at: number }

export type MarkTarget = { kind: 'item'; itemId: string } | { kind: 'plan'; planId: string; key: string }

export const itemMarkId = (itemId: string) => `i:${itemId}`
export const portionMarkId = (planId: string, key: string) => `p:${planId}:${key}`

export function parseMarkId(id: string): MarkTarget | null {
  if (id.startsWith('i:') && id.length > 2) return { kind: 'item', itemId: id.slice(2) }
  if (!id.startsWith('p:')) return null
  const rest = id.slice(2)
  const colon = rest.indexOf(':')
  if (colon <= 0 || colon === rest.length - 1) return null
  return { kind: 'plan', planId: rest.slice(0, colon), key: rest.slice(colon + 1) }
}

export type MarkRow = { state: StoredState; updatedAt: number }

// 印を当てたあとの行。行の方が新しい(か同じ時刻の)ときは null で、何も変えない
export function resolveMark(row: MarkRow, mark: Mark): MarkRow | null {
  if (mark.at <= row.updatedAt) return null
  return { state: mark.state, updatedAt: mark.at }
}

// 同じ所への印は、新しい方の1つだけを貯める
export function queueMark(queue: Mark[], mark: Mark): Mark[] {
  const current = queue.find((m) => m.id === mark.id)
  if (current && current.at > mark.at) return queue
  return [...queue.filter((m) => m.id !== mark.id), mark]
}

// 送り終えた印を外す。送っている間に付け直した印(時刻が違う)は残す
export function dropSent(queue: Mark[], sent: Mark[]): Mark[] {
  return queue.filter((m) => !sent.some((s) => s.id === m.id && s.at === m.at))
}

// 貯めている印を行に重ねる。pending はまだサーバーに届いていない印
export function applyMarks<T extends { markId: string } & MarkRow>(rows: T[], queue: Mark[]): (T & { pending: boolean })[] {
  return rows.map((row) => {
    const mark = queue.find((m) => m.id === row.markId)
    const next = mark ? resolveMark(row, mark) : null
    return next ? { ...row, ...next, pending: true } : { ...row, pending: false }
  })
}

const isState = (v: unknown): v is MarkState => v === null || MARK_STATES.some((s) => s === v)

function toMark(value: unknown): Mark | null {
  const r = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  if (typeof r.id !== 'string' || !parseMarkId(r.id)) return null
  if (!isState(r.state) || typeof r.at !== 'number' || !Number.isFinite(r.at)) return null
  return { id: r.id, state: r.state, at: r.at }
}

// 端末に貯めた印を読む。壊れた値と前の版の形の印は捨てる
export function parseQueue(raw: string | null): Mark[] {
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value) ? value.map(toMark).filter((m): m is Mark => m !== null) : []
  } catch {
    return []
  }
}

// 端末の時計が進みすぎていると、その印がいつまでも勝ってしまう。受け取った時刻より5分以上先の印は受け取った時刻にそろえる
const CLOCK_SKEW_MS = 5 * 60 * 1000
export const MARKS_PER_REQUEST = 200

// 同じ所への印が2つあれば新しい方だけを残す
export function parseMarks(raw: unknown, now: number): Validation<Mark[]> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  if (!Array.isArray(data.marks)) return { ok: false, error: '入力が読めませんでした' }
  if (data.marks.length > MARKS_PER_REQUEST) return { ok: false, error: '印が多すぎます' }
  let marks: Mark[] = []
  for (const value of data.marks) {
    const mark = toMark(value)
    if (!mark) return { ok: false, error: '入力が読めませんでした' }
    const at = Math.trunc(mark.at)
    marks = queueMark(marks, { ...mark, at: Math.max(1, at > now + CLOCK_SKEW_MS ? now : at) })
  }
  return { ok: true, value: marks }
}

export type OpenPlan = {
  id: string
  dishId: string
  dishName: string
  plannedOn: string
  servings: number
  dishServings: number
  ingredients: Ingredient[]
}

// 1つの予定の1つの材料の分。同じ料理に同じ名前・単位の材料が2行あれば1つにまとめる。量は丸める前
export type Portion = {
  markId: string
  planId: string
  dishId: string
  dishName: string
  plannedOn: string
  key: string
  name: string
  amount: number | null
  unit: string | null
  state: StoredState
  updatedAt: number
}

// 予定の並び(日付の順)・材料の並びのまま
export function planPortions(plans: OpenPlan[], marks: Map<string, MarkRow>): Portion[] {
  const portions: Portion[] = []
  for (const plan of plans) {
    const byKey = new Map<string, Portion>()
    for (const ingredient of plan.ingredients) {
      const amount = scaleAmount(ingredient.amount, plan.servings, plan.dishServings)
      const key = lineKey(ingredient.name, ingredient.unit, amount !== null)
      const current = byKey.get(key)
      if (current) {
        if (amount !== null) current.amount = (current.amount ?? 0) + amount
        continue
      }
      const markId = portionMarkId(plan.id, key)
      const mark = marks.get(markId)
      const portion: Portion = {
        markId,
        planId: plan.id,
        dishId: plan.dishId,
        dishName: plan.dishName,
        plannedOn: plan.plannedOn,
        key,
        name: ingredient.name,
        amount,
        unit: ingredient.unit,
        state: mark?.state ?? null,
        updatedAt: mark?.updatedAt ?? 0,
      }
      byKey.set(key, portion)
      portions.push(portion)
    }
  }
  return portions
}

// 予定をやめたとき(作らなかった・別の料理を作ったときも)、その予定の分で買ってあった物。
// 予定から計算する行は予定と一緒に消えるので、手で足した「買った物」として残す(買った物を消すまで出る)
export function boughtShares(portions: Portion[]): { text: string; amount: number | null; unit: string | null }[] {
  return portions
    .filter((p) => p.state === 'bought')
    .map((p) => ({ text: p.name, amount: p.amount === null ? null : roundAmount(p.amount, p.unit), unit: p.unit }))
}

export type ManualItem = {
  id: string
  text: string
  amount: number | null
  unit: string | null
  state: MarkState
  createdAt: number
  updatedAt: number
}

export const manualMarkRows = <T extends ManualItem>(items: T[]) =>
  items.map((item) => ({ ...item, markId: itemMarkId(item.id) }))

export type ItemSource = { planId: string; dishId: string; dishName: string; plannedOn: string }

export type RowState = 'need' | 'bought' | 'home'

// 画面の1行。予定の材料の行は、名前・単位が同じで印も同じ内訳をまとめたもの。押すと内訳(markIds)の全部に印を付ける
export type ShoppingRow = {
  id: string
  name: string
  amount: number | null
  unit: string | null
  state: RowState
  markIds: string[]
  // どの予定の分か(日付の順)。手で足した物は空
  sources: ItemSource[]
  pending: boolean
  // 並べる順。まだ買っていない行は出てきた順、買った物・家にある物は印を付けた時刻
  order: number
  markedAt: number
}

export type ShoppingRange = 'week' | 'all'

// 今週(日曜始まりの週の土曜まで)か、今日以降全部
export function inRange(plannedOn: string, range: ShoppingRange, today: string): boolean {
  return range === 'all' || plannedOn <= weekDates(weekStart(today))[6]!
}

type Pending<T> = T & { pending: boolean }

// 内訳を名前・単位・印でまとめて行にする。合計してから丸める(料理ごとに丸めると誤差が積もる)
export function buildRows(
  portions: Pending<Portion>[],
  items: Pending<ManualItem & { markId: string }>[],
): ShoppingRow[] {
  const rows = new Map<string, ShoppingRow & { raw: number | null }>()
  portions.forEach((portion, i) => {
    if (portion.state === 'cleared') return
    const state: RowState = portion.state ?? 'need'
    const id = `p|${state}|${portion.key}`
    const row = rows.get(id) ?? {
      id,
      name: portion.name,
      amount: null,
      raw: portion.amount === null ? null : 0,
      unit: portion.unit,
      state,
      markIds: [],
      sources: [],
      pending: false,
      order: i,
      markedAt: 0,
    }
    if (portion.amount !== null) row.raw = (row.raw ?? 0) + portion.amount
    row.markIds.push(portion.markId)
    if (!row.sources.some((s) => s.planId === portion.planId)) {
      row.sources.push({
        planId: portion.planId,
        dishId: portion.dishId,
        dishName: portion.dishName,
        plannedOn: portion.plannedOn,
      })
    }
    row.pending ||= portion.pending
    row.markedAt = Math.max(row.markedAt, portion.updatedAt)
    rows.set(id, row)
  })
  const fromPlans = [...rows.values()].map(({ raw, ...row }) => ({
    ...row,
    amount: raw === null ? null : roundAmount(raw, row.unit),
  }))
  const manual = items.map(
    (item): ShoppingRow => ({
      id: `i|${item.id}`,
      name: item.text,
      amount: item.amount,
      unit: item.unit,
      state: item.state ?? 'need',
      markIds: [item.markId],
      sources: [],
      pending: item.pending,
      order: portions.length + item.createdAt,
      markedAt: item.updatedAt,
    }),
  )
  return [...fromPlans, ...manual]
}

// 行を押したときの印。まだの行は買った、買った物と家にある物はまだに戻す
export const toggledState = (row: Pick<ShoppingRow, 'state'>): MarkState => (row.state === 'need' ? 'bought' : null)

export const MULTI_GROUP = 'multi'

export type ShoppingGroup<T> = {
  // 1つの予定の物はその予定の id、いくつかの料理の物は MULTI_GROUP、「その他」は ''
  key: string
  dishName: string | null
  dishId: string | null
  plannedOn: string | null
  items: T[]
}

const groupKey = (row: ShoppingRow) =>
  row.sources.length === 0 ? '' : row.sources.length === 1 ? row.sources[0]!.planId : MULTI_GROUP

const groupRank = (key: string) => (key === MULTI_GROUP ? 0 : key ? 1 : 2)

// まだ買っていない行を、いくつかの料理に使う物を先頭に、料理(予定)ごとのまとまりを予定の日の順に、手で足した物を「その他」として最後に置く。
// 買った物と家にある物は、それぞれ印を付けた順に下へ
export function arrangeShopping<T extends ShoppingRow>(rows: T[]) {
  const groups = new Map<string, ShoppingGroup<T>>()
  for (const row of [...rows].sort((a, b) => a.order - b.order)) {
    if (row.state !== 'need') continue
    const key = groupKey(row)
    const single = key && key !== MULTI_GROUP ? row.sources[0]! : null
    const group = groups.get(key) ?? {
      key,
      dishName: single?.dishName ?? null,
      dishId: single?.dishId ?? null,
      plannedOn: single?.plannedOn ?? null,
      items: [],
    }
    group.items.push(row)
    groups.set(key, group)
  }
  const ordered = [...groups.values()].sort(
    (a, b) =>
      groupRank(a.key) - groupRank(b.key) ||
      (a.plannedOn ?? '').localeCompare(b.plannedOn ?? '') ||
      a.key.localeCompare(b.key),
  )
  const marked = (state: RowState) =>
    rows.filter((r) => r.state === state).sort((a, b) => a.markedAt - b.markedAt || a.order - b.order)
  return { groups: ordered, bought: marked('bought'), home: marked('home') }
}

// 画面に出す行。範囲の外の予定の分は出さない
export function shoppingRows(
  data: { today: string; items: ManualItem[]; portions: Portion[] },
  queue: Mark[],
  range: ShoppingRange,
): ShoppingRow[] {
  const portions = data.portions.filter((p) => inRange(p.plannedOn, range, data.today))
  return buildRows(applyMarks(portions, queue), applyMarks(manualMarkRows(data.items), queue))
}

// 手で足す物。前後の空白を除き、同じ文字は1つにする
export function parseItemTexts(raw: unknown): Validation<string[]> {
  const texts = Array.isArray(raw)
    ? [...new Set(raw.filter((v): v is string => typeof v === 'string').map((v) => v.trim()))].filter(Boolean)
    : []
  if (texts.length > ITEMS_PER_REQUEST) {
    return { ok: false, error: `一度に足せるのは${ITEMS_PER_REQUEST}品までです` }
  }
  if (texts.some((t) => t.length > ITEM_MAX)) {
    return { ok: false, error: `1品は${ITEM_MAX}文字までです` }
  }
  return { ok: true, value: texts }
}

export type AddItemsInput = { texts: string[] }

export function parseAddItems(raw: unknown): Validation<{ texts: string[] }> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const texts = parseItemTexts(data.texts)
  if (!texts.ok) return texts
  if (texts.value.length === 0) return { ok: false, error: '買う物を入れてください' }
  return { ok: true, value: { texts: texts.value } }
}
