import { daysBetween, isIsoDate } from './dates'
import { type Validation, parseDishName } from './log-input'

export const SUGGEST_MIN_RATING = 4
export const SUGGEST_MIN_DAYS = 14
// その日の前後この日数に同じ料理の予定があれば、おすすめに出さない
export const SUGGEST_PLAN_GAP = 7

// 献立に追加するシートの「おすすめ」。★4以上で、その日までに14日以上作っておらず、その日の前後7日に予定の無い料理。
// ★の高い順、同じなら長く作っていない順
export function suggestDishes<
  T extends { id: string; name: string; avgRating: number | null; lastCookedOn: string | null },
>(dishes: T[], plans: { dishId: string; plannedOn: string }[], date: string): T[] {
  const nearby = new Set(
    plans
      .filter((p) => Math.abs(daysBetween(p.plannedOn, date)) <= SUGGEST_PLAN_GAP)
      .map((p) => p.dishId),
  )
  return dishes
    .filter(
      (d) =>
        d.avgRating !== null &&
        d.avgRating >= SUGGEST_MIN_RATING &&
        d.lastCookedOn !== null &&
        daysBetween(d.lastCookedOn, date) >= SUGGEST_MIN_DAYS &&
        !nearby.has(d.id),
    )
    .sort(
      (a, b) =>
        (b.avgRating ?? 0) - (a.avgRating ?? 0) ||
        (a.lastCookedOn ?? '').localeCompare(b.lastCookedOn ?? '') ||
        a.name.localeCompare(b.name, 'ja'),
    )
}

export const SERVINGS_MAX = 20

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

// 人数(予定の人数・料理が何人分か)。1〜20 の整数
export function parseServings(raw: unknown): Validation<number> {
  if (!Number.isInteger(raw) || (raw as number) < 1 || (raw as number) > SERVINGS_MAX) {
    return { ok: false, error: `人数は1〜${SERVINGS_MAX}人で入れてください` }
  }
  return { ok: true, value: raw as number }
}

// 料理は id(今ある料理)か名前(新しい名前なら料理も作る)で指す。servings を省くと、家の外していないメンバーの数になる
export type SavePlanInput = { plannedOn: string; dishId?: string; name?: string; servings?: number }

export type ValidPlan = {
  plannedOn: string
  dish: { id: string } | { name: string }
  servings: number | null
}

export function parsePlanInput(raw: unknown): Validation<ValidPlan> {
  if (!isRecord(raw)) return { ok: false, error: '入力が読めませんでした' }
  if (!isIsoDate(raw.plannedOn)) return { ok: false, error: '日付が正しくありません' }
  let dish: ValidPlan['dish']
  if (typeof raw.dishId === 'string' && raw.dishId) dish = { id: raw.dishId }
  else {
    const name = parseDishName(raw.name)
    if (!name.ok) return name
    dish = { name: name.value }
  }
  if (raw.servings === undefined) return { ok: true, value: { plannedOn: raw.plannedOn, dish, servings: null } }
  const servings = parseServings(raw.servings)
  if (!servings.ok) return servings
  return { ok: true, value: { plannedOn: raw.plannedOn, dish, servings: servings.value } }
}

export type PlanPatch = { plannedOn?: string; servings?: number }

export function parsePlanPatch(raw: unknown): Validation<PlanPatch> {
  if (!isRecord(raw)) return { ok: false, error: '入力が読めませんでした' }
  const patch: PlanPatch = {}
  if ('plannedOn' in raw) {
    if (!isIsoDate(raw.plannedOn)) return { ok: false, error: '日付が正しくありません' }
    patch.plannedOn = raw.plannedOn
  }
  if ('servings' in raw) {
    const servings = parseServings(raw.servings)
    if (!servings.ok) return servings
    patch.servings = servings.value
  }
  return { ok: true, value: patch }
}
