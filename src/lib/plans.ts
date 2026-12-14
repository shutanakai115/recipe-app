import { addDays, daysBetween, isIsoDate } from './dates'
import { type Validation, parseDishName, parseIngredients, parseReferenceUrl } from './log-input'

export type LinkablePlan = {
  id: string
  dishId: string
  plannedOn: string
  cookLogId: string | null
  createdAt: number
}

// 保存する記録に結ぶ予定を選ぶ。
// 予定の「作った」から開いた記録(requestedId)は、その予定がまだ作っていない同じ料理の予定なら、日付を変えていても結ぶ。
// それ以外は、同じ日・同じ料理のまだ作っていない予定のうち、先に入れたものに結ぶ
export function planToLink(
  plans: LinkablePlan[],
  log: { dishId: string; cookedOn: string },
  requestedId?: string,
): string | null {
  const open = plans.filter((p) => p.cookLogId === null && p.dishId === log.dishId)
  const requested = requestedId ? open.find((p) => p.id === requestedId) : undefined
  if (requested) return requested.id
  const sameDay = open
    .filter((p) => p.plannedOn === log.cookedOn)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
  return sameDay[0]?.id ?? null
}

export const PICK_MIN_RATING = 4
export const PICK_MIN_DAYS = 14

// 「今日なに作る？」の候補。★4以上で、最後に作ってから14日以上たった料理
export function pickCandidates<T extends { avgRating: number | null; lastCookedOn: string | null }>(
  dishes: T[],
  today: string,
): T[] {
  return dishes.filter(
    (d) =>
      d.avgRating !== null &&
      d.avgRating >= PICK_MIN_RATING &&
      d.lastCookedOn !== null &&
      daysBetween(d.lastCookedOn, today) >= PICK_MIN_DAYS,
  )
}

// 候補からランダムに1つ。2つ以上あれば、今出ている料理は避ける
export function pickAnother<T extends { id: string }>(
  candidates: T[],
  currentId: string | null,
  random: () => number,
): T | null {
  const pool = candidates.length > 1 ? candidates.filter((c) => c.id !== currentId) : candidates
  if (pool.length === 0) return null
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!
}

// 「今日」の画面の出し分け。今日もう記録していれば記録、まだ作っていない今日の予定があれば予定、
// どちらも無ければ「今日なに作る？」
export type TodayView<P, L> =
  | { kind: 'cooked'; logs: L[]; leftover: P[] }
  | { kind: 'planned'; plans: P[] }
  | { kind: 'free' }

export function todayView<P extends { cookLogId: string | null }, L>(
  todayPlans: P[],
  todayLogs: L[],
): TodayView<P, L> {
  const open = todayPlans.filter((p) => p.cookLogId === null)
  if (todayLogs.length > 0) return { kind: 'cooked', logs: todayLogs, leftover: open }
  if (open.length > 0) return { kind: 'planned', plans: open }
  return { kind: 'free' }
}

// 献立の画面に並べる日。今日から days 日分
export function planDays(today: string, days = 14): string[] {
  return Array.from({ length: days }, (_, i) => addDays(today, i))
}

export const NOTE_MAX = 100
export const ITEM_MAX = 100
export const ITEMS_PER_REQUEST = 50

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

// メモは1行。改行は空白にする
export function parseNote(raw: unknown): Validation<string | null> {
  const note = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : ''
  if (note.length > NOTE_MAX) return { ok: false, error: `メモは${NOTE_MAX}文字までです` }
  return { ok: true, value: note || null }
}

export function parseItemTexts(raw: unknown): Validation<string[]> {
  const texts = parseIngredients(raw)
  if (texts.length > ITEMS_PER_REQUEST) {
    return { ok: false, error: `一度に足せるのは${ITEMS_PER_REQUEST}品までです` }
  }
  if (texts.some((t) => t.length > ITEM_MAX)) {
    return { ok: false, error: `1品は${ITEM_MAX}文字までです` }
  }
  return { ok: true, value: texts }
}

export type SavePlanInput = {
  plannedOn: string
  name: string
  referenceUrl?: string
  // 料理の材料が空のときだけ、料理の材料に入れる
  ingredients?: string[]
  note?: string
  // 買い物リストに足す物
  shopping?: string[]
}

export type ValidPlan = {
  plannedOn: string
  name: string
  referenceUrl: string | null
  ingredients: string[]
  note: string | null
  shopping: string[]
}

export function parsePlanInput(raw: unknown): Validation<ValidPlan> {
  if (!isRecord(raw)) return { ok: false, error: '入力が読めませんでした' }
  if (!isIsoDate(raw.plannedOn)) return { ok: false, error: '日付が正しくありません' }
  const name = parseDishName(raw.name)
  if (!name.ok) return name
  const url = parseReferenceUrl(raw.referenceUrl)
  if (!url.ok) return url
  const note = parseNote(raw.note)
  if (!note.ok) return note
  const shopping = parseItemTexts(raw.shopping)
  if (!shopping.ok) return shopping
  return {
    ok: true,
    value: {
      plannedOn: raw.plannedOn,
      name: name.value,
      referenceUrl: url.value,
      ingredients: parseIngredients(raw.ingredients),
      note: note.value,
      shopping: shopping.value,
    },
  }
}

export type PlanPatch = { plannedOn?: string; note?: string | null }

export function parsePlanPatch(raw: unknown): Validation<PlanPatch> {
  if (!isRecord(raw)) return { ok: false, error: '入力が読めませんでした' }
  const patch: PlanPatch = {}
  if ('plannedOn' in raw) {
    if (!isIsoDate(raw.plannedOn)) return { ok: false, error: '日付が正しくありません' }
    patch.plannedOn = raw.plannedOn
  }
  if ('note' in raw) {
    const note = parseNote(raw.note)
    if (!note.ok) return note
    patch.note = note.value
  }
  return { ok: true, value: patch }
}
