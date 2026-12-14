import { type Ingredient, roundAmount, scaleAmount } from './ingredients'
import type { Validation } from './log-input'

// 「買い物リストを作る」。日の範囲の、まだ作っていない・まだ足していない予定の材料を人数分に計算し直し、
// 名前と単位がまったく同じ材料は合計する

export type DraftPlan = {
  id: string
  dishName: string
  plannedOn: string
  cookLogId: string | null
  // 材料を買い物リストに足した時刻。null ならまだ足していない
  listedAt: number | null
  servings: number
  dishServings: number
  ingredients: Ingredient[]
}

export type DraftSource = { planId: string; dishName: string; plannedOn: string }

export type DraftLine = {
  key: string
  name: string
  amount: number | null
  unit: string | null
  sources: DraftSource[]
}

// 範囲の初期値は今日から7日
export const DRAFT_DAYS = 7

// まだ作っていない・まだ材料を足していない予定
export const isUnlisted = (p: Pick<DraftPlan, 'cookLogId' | 'listedAt'>) =>
  p.cookLogId === null && p.listedAt === null

// 範囲の中(両端を含む)の、まだ足していない予定
export function plansToList<T extends Pick<DraftPlan, 'plannedOn' | 'cookLogId' | 'listedAt'>>(
  plans: T[],
  from: string,
  to: string,
): T[] {
  return plans.filter((p) => isUnlisted(p) && p.plannedOn >= from && p.plannedOn <= to)
}

// 量の無い材料(「塩 少々」「鶏むね肉」)は量のある材料と合計しない。同じ書き方のものは1行にまとめる
export const lineKey = (name: string, unit: string | null, hasAmount: boolean) =>
  `${name}\u0001${unit ?? ''}\u0001${hasAmount ? 'n' : 'x'}`

// 予定の並び(日付の順)・材料の並びのまま、最初に出た位置に行を置く
export function draftLines(plans: DraftPlan[]): DraftLine[] {
  const lines = new Map<string, DraftLine>()
  for (const plan of plans) {
    for (const ingredient of plan.ingredients) {
      const amount = scaleAmount(ingredient.amount, plan.servings, plan.dishServings)
      const key = lineKey(ingredient.name, ingredient.unit, amount !== null)
      const line = lines.get(key) ?? {
        key,
        name: ingredient.name,
        amount: amount === null ? null : 0,
        unit: ingredient.unit,
        sources: [],
      }
      if (amount !== null) line.amount = (line.amount ?? 0) + amount
      if (!line.sources.some((s) => s.planId === plan.id)) {
        line.sources.push({ planId: plan.id, dishName: plan.dishName, plannedOn: plan.plannedOn })
      }
      lines.set(key, line)
    }
  }
  // 合計してから丸める(料理ごとに丸めると誤差が積もる)
  return [...lines.values()].map((line) =>
    line.amount === null ? line : { ...line, amount: roundAmount(line.amount, line.unit) },
  )
}

const PLANS_PER_DRAFT = 100

// 足す予定と、外した行(家にある物)の key。量はサーバーで計算し直す
export type AddDraftInput = { planIds: string[]; skip: string[] }

export function parseDraftInput(raw: unknown): Validation<AddDraftInput> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const strings = (v: unknown) =>
    Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string' && s !== ''))] : null
  const planIds = strings(data.planIds)
  const skip = strings(data.skip ?? [])
  if (!planIds || !skip) return { ok: false, error: '入力が読めませんでした' }
  if (planIds.length === 0) return { ok: false, error: '足す予定がありません' }
  if (planIds.length > PLANS_PER_DRAFT) return { ok: false, error: '一度に足せる予定が多すぎます' }
  return { ok: true, value: { planIds, skip } }
}
