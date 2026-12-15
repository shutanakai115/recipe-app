import { daysBetween, isIsoDate } from './dates'
import { type Validation, parseDishName } from './log-input'

export const SUGGEST_MIN_DAYS = 14
export const SUGGEST_PLAN_GAP = 7

export function suggestDishes<
  T extends { id: string; name: string; liked: number; disliked: boolean; lastCookedOn: string | null },
>(dishes: T[], plans: { dishId: string; plannedOn: string }[], date: string): T[] {
  const nearby = new Set(
    plans
      .filter((p) => Math.abs(daysBetween(p.plannedOn, date)) <= SUGGEST_PLAN_GAP)
      .map((p) => p.dishId),
  )
  return dishes
    .filter(
      (d) =>
        d.liked > 0 &&
        !d.disliked &&
        // Stryker disable next-line ConditionalExpression: daysBetween(null, date) is NaN, so the dish is excluded anyway
        d.lastCookedOn !== null &&
        daysBetween(d.lastCookedOn, date) >= SUGGEST_MIN_DAYS &&
        !nearby.has(d.id),
    )
    .sort(
      (a, b) =>
        b.liked - a.liked ||
        (a.lastCookedOn ?? '').localeCompare(b.lastCookedOn ?? '') ||
        a.name.localeCompare(b.name, 'ja'),
    )
}

export const OUTCOMES = ['cooked', 'other', 'skipped'] as const
export type Outcome = (typeof OUTCOMES)[number]
export type PlanStatus = Outcome | 'pending'

export const planStatus = (plan: { outcome: Outcome | null }): PlanStatus => plan.outcome ?? 'pending'

export const canUndoOutcome = (plan: { outcome: Outcome | null; cookLogId: string | null }) =>
  plan.outcome !== null && plan.cookLogId === null

export const ASK_DAYS = 7

export const skipKind = (plannedOn: string, today: string): 'delete' | 'skipped' =>
  plannedOn > today ? 'delete' : 'skipped'

export const SERVINGS_MAX = 20

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

export function parseServings(raw: unknown): Validation<number> {
  if (!Number.isInteger(raw) || (raw as number) < 1 || (raw as number) > SERVINGS_MAX) {
    return { ok: false, error: `人数は1〜${SERVINGS_MAX}人で入れてください` }
  }
  return { ok: true, value: raw as number }
}

export type SavePlanInput = { plannedOn: string; dishId?: string; name?: string; servings?: number; mealTagId?: string }

export type ValidPlan = {
  plannedOn: string
  dish: { id: string } | { name: string }
  servings: number | null
  mealTagId: string | undefined
}

const parseMealTagId = (raw: unknown): Validation<string | undefined> =>
  raw === undefined || (typeof raw === 'string' && raw !== '')
    ? { ok: true, value: raw }
    : { ok: false, error: '時間を選んでください' }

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
  const mealTagId = parseMealTagId(raw.mealTagId)
  if (!mealTagId.ok) return mealTagId
  if (raw.servings === undefined) {
    return { ok: true, value: { plannedOn: raw.plannedOn, dish, servings: null, mealTagId: mealTagId.value } }
  }
  const servings = parseServings(raw.servings)
  if (!servings.ok) return servings
  return { ok: true, value: { plannedOn: raw.plannedOn, dish, servings: servings.value, mealTagId: mealTagId.value } }
}

export type PlanPatch = { plannedOn?: string; servings?: number; mealTagId?: string }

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
  if ('mealTagId' in raw) {
    const mealTagId = parseMealTagId(raw.mealTagId ?? null)
    if (!mealTagId.ok) return mealTagId
    patch.mealTagId = mealTagId.value
  }
  return { ok: true, value: patch }
}

export type OutcomeRequest = { outcome: 'skipped' } | { outcome: null }

export function parseOutcomeInput(raw: unknown): Validation<OutcomeRequest> {
  if (!isRecord(raw)) return { ok: false, error: '入力が読めませんでした' }
  if (raw.outcome === null) return { ok: true, value: { outcome: null } }
  if (raw.outcome === 'skipped') return { ok: true, value: { outcome: 'skipped' } }
  return { ok: false, error: '状態が読めませんでした' }
}
