import { daysBetween, isIsoDate } from './dates'
import { type ReactionInput, type ValidReaction, type Validation, parseDishName, parseReaction } from './log-input'

export const SUGGEST_MIN_DAYS = 14
// その日の前後この日数に同じ料理の予定があれば、おすすめに出さない
export const SUGGEST_PLAN_GAP = 7

// 献立に追加するシートの「おすすめ」。また食べたいかお気に入りが付いていて、苦手が付いていない、
// その日までに14日以上作っておらず、その日の前後7日に予定(作らなかった・別の料理を作った予定は除く)の無い料理。
// また食べたい・お気に入りの多い順、同じなら長く作っていない順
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

// 予定の状態。outcome が空ならまだ決まっていない
export const OUTCOMES = ['cooked', 'other', 'skipped'] as const
export type Outcome = (typeof OUTCOMES)[number]
export type PlanStatus = Outcome | 'pending'

export const planStatus = (plan: { outcome: Outcome | null }): PlanStatus => plan.outcome ?? 'pending'

// 「作らなかった」「別の料理を作った(記録しなかった)」は取り消して、まだ決まっていない予定に戻せる。
// 記録のある予定は、記録を消すと戻る
export const canUndoOutcome = (plan: { outcome: Outcome | null; cookLogId: string | null }) =>
  plan.outcome !== null && plan.cookLogId === null

// 前の日までの、状態の付いていない予定(今日の献立カードの上で「昨日の〇〇はどうだった？」と聞く)。
// 聞くのは今日より前の days 日まで。新しい日の順
export const ASK_DAYS = 7

export function plansToAsk<T extends { plannedOn: string; outcome: Outcome | null }>(
  plans: T[],
  today: string,
  days = ASK_DAYS,
): T[] {
  return plans
    .filter((p) => p.outcome === null && p.plannedOn < today && daysBetween(p.plannedOn, today) <= days)
    .sort((a, b) => b.plannedOn.localeCompare(a.plannedOn))
}

// 「作らなかった」の「やめる」。今日より先の予定は消し、今日までの予定は「作らなかった」として残す(カレンダーに残る)
export const skipKind = (plannedOn: string, today: string): 'delete' | 'skipped' =>
  plannedOn > today ? 'delete' : 'skipped'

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
// mealTagId は時間のタグ。省くと家の「夕食」(無ければ空)
export type SavePlanInput = { plannedOn: string; dishId?: string; name?: string; servings?: number; mealTagId?: string | null }

export type ValidPlan = {
  plannedOn: string
  dish: { id: string } | { name: string }
  servings: number | null
  mealTagId: string | null | undefined
}

const parseMealTagId = (raw: unknown): Validation<string | null | undefined> =>
  raw === undefined || raw === null || (typeof raw === 'string' && raw !== '')
    ? { ok: true, value: raw as string | null | undefined }
    : { ok: false, error: '時間が読めませんでした' }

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

export type PlanPatch = { plannedOn?: string; servings?: number; mealTagId?: string | null }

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
    const mealTagId = parseMealTagId(raw.mealTagId)
    if (!mealTagId.ok) return mealTagId
    patch.mealTagId = mealTagId.value ?? null
  }
  return { ok: true, value: patch }
}

// 予定の状態を付ける。cooked と other(料理を選んだとき)は記録を作り、自分の反応と作った人を一緒に保存する。
// other で料理を選ばなければ何も記録しない。outcome: null は取り消し(記録の無い予定だけ)
export type OutcomeRequest =
  | { outcome: 'cooked'; reaction?: ReactionInput; cooks?: string[] }
  | { outcome: 'other'; dishId?: string; name?: string; reaction?: ReactionInput; cooks?: string[] }
  | { outcome: 'skipped' }
  | { outcome: null }

export type ValidOutcome =
  | { outcome: 'cooked'; reaction: ValidReaction; cooks: string[] }
  | { outcome: 'other'; dish: { id: string } | { name: string } | null; reaction: ValidReaction; cooks: string[] }
  | { outcome: 'skipped' }
  | { outcome: null }

const memberIds = (raw: unknown) =>
  Array.isArray(raw) ? [...new Set(raw.filter((v): v is string => typeof v === 'string' && v !== ''))] : []

export function parseOutcomeInput(raw: unknown): Validation<ValidOutcome> {
  if (!isRecord(raw)) return { ok: false, error: '入力が読めませんでした' }
  if (raw.outcome === null) return { ok: true, value: { outcome: null } }
  if (raw.outcome === 'skipped') return { ok: true, value: { outcome: 'skipped' } }
  if (raw.outcome !== 'cooked' && raw.outcome !== 'other') return { ok: false, error: '状態が読めませんでした' }
  const reaction = parseReaction(raw.reaction ?? {})
  if (!reaction.ok) return reaction
  const cooks = memberIds(raw.cooks)
  if (raw.outcome === 'cooked') return { ok: true, value: { outcome: 'cooked', reaction: reaction.value, cooks } }
  let dish: { id: string } | { name: string } | null = null
  if (typeof raw.dishId === 'string' && raw.dishId) dish = { id: raw.dishId }
  else if (raw.name !== undefined) {
    const name = parseDishName(raw.name)
    if (!name.ok) return name
    dish = { name: name.value }
  }
  return { ok: true, value: { outcome: 'other', dish, reaction: reaction.value, cooks } }
}
