import type { Validation } from './log-input'
import { parseItemTexts } from './plans'

// 買い物リストの印。端末に貯めてから送り、サーバーでは updated_at の新しい方を残す。
// at は印を付けた(外した)時刻(ms)で、行の updated_at になる
export type Mark = { itemId: string; checked: boolean; at: number }

export type MarkState = { checkedAt: number | null; updatedAt: number }

// 印を当てたあとの行。行の方が新しい(か同じ時刻の)ときは null で、何も変えない
export function resolveMark(row: MarkState, mark: Mark): MarkState | null {
  if (mark.at <= row.updatedAt) return null
  return { checkedAt: mark.checked ? mark.at : null, updatedAt: mark.at }
}

// 同じ品目への印は、新しい方の1つだけを貯める
export function queueMark(queue: Mark[], mark: Mark): Mark[] {
  const current = queue.find((m) => m.itemId === mark.itemId)
  if (current && current.at > mark.at) return queue
  return [...queue.filter((m) => m.itemId !== mark.itemId), mark]
}

// 送り終えた印を外す。送っている間に付け直した印(時刻が違う)は残す
export function dropSent(queue: Mark[], sent: Mark[]): Mark[] {
  return queue.filter((m) => !sent.some((s) => s.itemId === m.itemId && s.at === m.at))
}

// 貯めている印を画面の行に重ねる。pending はまだサーバーに届いていない印
export function applyMarks<T extends { id: string } & MarkState>(
  items: T[],
  queue: Mark[],
): (T & { pending: boolean })[] {
  return items.map((item) => {
    const mark = queue.find((m) => m.itemId === item.id)
    const next = mark ? resolveMark(item, mark) : null
    return next ? { ...item, ...next, pending: true } : { ...item, pending: false }
  })
}

function toMark(value: unknown): Mark | null {
  const r = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  if (typeof r.itemId !== 'string' || !r.itemId) return null
  if (typeof r.checked !== 'boolean' || typeof r.at !== 'number' || !Number.isFinite(r.at)) return null
  return { itemId: r.itemId, checked: r.checked, at: r.at }
}

// 端末に貯めた印を読む。壊れた値は捨てる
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
const MARKS_PER_REQUEST = 200

export function parseMarks(raw: unknown, now: number): Validation<Mark[]> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  if (!Array.isArray(data.marks)) return { ok: false, error: '入力が読めませんでした' }
  if (data.marks.length > MARKS_PER_REQUEST) return { ok: false, error: '印が多すぎます' }
  const marks: Mark[] = []
  for (const value of data.marks) {
    const mark = toMark(value)
    if (!mark) return { ok: false, error: '入力が読めませんでした' }
    const at = Math.trunc(mark.at)
    marks.push({ ...mark, at: Math.max(1, at > now + CLOCK_SKEW_MS ? now : at) })
  }
  return { ok: true, value: marks }
}

export type ShoppingRow = {
  id: string
  text: string
  checkedAt: number | null
  createdAt: number
  mealPlanId: string | null
  plannedOn: string | null
  dishName: string | null
}

export type ShoppingGroup<T> = {
  // 予定の id。「その他」は ''
  key: string
  dishName: string | null
  plannedOn: string | null
  items: T[]
}

// 料理(予定)ごとのまとまりを予定の日の順に並べ、料理の無い物を「その他」として最後に置く。
// 印を付けた物はまとまりから外し、「買った物」に印を付けた順で沈める
export function arrangeShopping<T extends ShoppingRow>(items: T[]) {
  const byCreated = [...items].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
  const groups = new Map<string, ShoppingGroup<T>>()
  for (const item of byCreated) {
    if (item.checkedAt !== null) continue
    const key = item.mealPlanId ?? ''
    const group = groups.get(key) ?? {
      key,
      dishName: item.mealPlanId ? item.dishName : null,
      plannedOn: item.mealPlanId ? item.plannedOn : null,
      items: [],
    }
    group.items.push(item)
    groups.set(key, group)
  }
  const ordered = [...groups.values()].sort((a, b) => {
    if (!a.key || !b.key) return a.key ? -1 : b.key ? 1 : 0
    return (a.plannedOn ?? '').localeCompare(b.plannedOn ?? '') || a.key.localeCompare(b.key)
  })
  const bought = byCreated
    .filter((i) => i.checkedAt !== null)
    .sort((a, b) => (a.checkedAt ?? 0) - (b.checkedAt ?? 0))
  return { groups: ordered, bought }
}

export type AddItemsInput = { texts: string[]; mealPlanId?: string }

export function parseAddItems(raw: unknown): Validation<{ texts: string[]; mealPlanId: string | null }> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const texts = parseItemTexts(data.texts)
  if (!texts.ok) return texts
  if (texts.value.length === 0) return { ok: false, error: '買う物を入れてください' }
  const mealPlanId = typeof data.mealPlanId === 'string' && data.mealPlanId ? data.mealPlanId : null
  return { ok: true, value: { texts: texts.value, mealPlanId } }
}
