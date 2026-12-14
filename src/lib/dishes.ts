import { type Ingredient, parseIngredientList } from './ingredients'
import { type Validation, parseReferenceUrl } from './log-input'
import { parseServings } from './plans'

export const SORT_KEYS = ['rating', 'stale', 'count'] as const
export type SortKey = (typeof SORT_KEYS)[number]

// cook はその人が作った記録のある料理だけに絞る
export type DishesSearch = { sort?: SortKey; q?: string; min?: number; cook?: string }

export type MemberAverage = { memberId: string; avg: number }

export type DishSummary = {
  id: string
  name: string
  referenceUrl: string | null
  count: number
  lastCookedOn: string | null
  avgRating: number | null
  memberAverages: MemberAverage[]
}

export function parseDishesSearch(search: Record<string, unknown>): DishesSearch {
  const sort = SORT_KEYS.find((k) => k === search.sort)
  const q = typeof search.q === 'string' && search.q.trim() ? search.q.trim() : undefined
  const min = Number(search.min)
  const cook = typeof search.cook === 'string' && search.cook ? search.cook : undefined
  return {
    ...(sort ? { sort } : {}),
    ...(q ? { q } : {}),
    ...(Number.isFinite(min) && min >= 1 && min <= 5 ? { min } : {}),
    ...(cook ? { cook } : {}),
  }
}

// 並べるのに使う所だけ(献立に追加するシートの料理はメンバー別の平均を持たない)
type Rankable = Omit<DishSummary, 'memberAverages'>

type Compare = (a: Rankable, b: Rankable) => number

const byAvgDesc: Compare = (a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0)
const byCountDesc: Compare = (a, b) => b.count - a.count
const byLastAsc: Compare = (a, b) => (a.lastCookedOn ?? '').localeCompare(b.lastCookedOn ?? '')
const byName: Compare = (a, b) => a.name.localeCompare(b.name, 'ja')

const comparators: Record<SortKey, Compare[]> = {
  rating: [byAvgDesc, byCountDesc, byName],
  stale: [byLastAsc, byAvgDesc, byName],
  count: [byCountDesc, byAvgDesc, byName],
}

// 記録0件(未記録)の料理はどの並びでも末尾。min を指定すると平均★が min 未満と未記録を外す
export function rankDishes<T extends Rankable>(
  dishes: T[],
  search: Pick<DishesSearch, 'sort' | 'min'>,
): T[] {
  const order = comparators[search.sort ?? 'rating']
  const compare: Compare = (a, b) => {
    for (const c of order) {
      const d = c(a, b)
      if (d !== 0) return d
    }
    return 0
  }
  const recorded = dishes.filter((d) => d.count > 0)
  const unrecorded = dishes.filter((d) => d.count === 0)
  const { min } = search
  const filtered =
    min === undefined ? recorded : recorded.filter((d) => d.avgRating !== null && d.avgRating >= min)
  return [
    ...filtered.sort(compare),
    ...(min === undefined ? unrecorded.sort(byName) : []),
  ]
}

export const DEFAULT_DISH_SERVINGS = 2
export const DISH_NAME_MAX = 100

// 名前の無い料理(リンクだけで登録した料理)は「名前なし」と出す
export const NO_NAME = '名前なし'
export const dishLabel = (name: string) => name || NO_NAME

export type DishInput = {
  name: string
  referenceUrl: string | null
  servings: number
  ingredients: Ingredient[]
  memo: string | null
}

// 画面から送る形。名前と材料は任意、何人分は省くと2人分
export type DishRequest = {
  name?: string
  referenceUrl: string
  servings?: number
  ingredients: Ingredient[]
  memo: string
}

export function parseDishInput(raw: unknown): Validation<DishInput> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  // 名前は任意(リンクだけでも登録できる)。どちらも無ければ通さない
  const name = typeof data.name === 'string' ? data.name.replace(/\s+/g, ' ').trim() : ''
  if (name.length > DISH_NAME_MAX) return { ok: false, error: `料理名は${DISH_NAME_MAX}文字までです` }
  const url = parseReferenceUrl(data.referenceUrl)
  if (!url.ok) return url
  if (!name && !url.value) return { ok: false, error: '料理名かリンクを入れてください' }
  const servings = data.servings === undefined ? { ok: true as const, value: DEFAULT_DISH_SERVINGS } : parseServings(data.servings)
  if (!servings.ok) return servings
  const ingredients = parseIngredientList(data.ingredients)
  if (!ingredients.ok) return ingredients
  const memo = typeof data.memo === 'string' ? data.memo.trim() : ''
  return {
    ok: true,
    value: {
      name,
      referenceUrl: url.value,
      servings: servings.value,
      ingredients: ingredients.value,
      memo: memo || null,
    },
  }
}

// LIKE の % と _ を文字どおりに探すためのパターン。ESCAPE '\' と組で使う
export function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
}
