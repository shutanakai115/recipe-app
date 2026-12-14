import { type Ingredient, parseIngredientList } from './ingredients'
import { type Validation, parseDishName, parseReferenceUrl } from './log-input'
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

type Compare = (a: DishSummary, b: DishSummary) => number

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
export function rankDishes<T extends DishSummary>(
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

export type DishInput = {
  name: string
  referenceUrl: string | null
  servings: number
  ingredients: Ingredient[]
  memo: string | null
}

// 画面から送る形。何人分は省くと2人分
export type DishRequest = {
  name: string
  referenceUrl: string
  servings?: number
  ingredients: Ingredient[]
  memo: string
}

export function parseDishInput(raw: unknown): Validation<DishInput> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const name = parseDishName(data.name)
  if (!name.ok) return name
  const url = parseReferenceUrl(data.referenceUrl)
  if (!url.ok) return url
  const servings = data.servings === undefined ? { ok: true as const, value: DEFAULT_DISH_SERVINGS } : parseServings(data.servings)
  if (!servings.ok) return servings
  const ingredients = parseIngredientList(data.ingredients)
  if (!ingredients.ok) return ingredients
  const memo = typeof data.memo === 'string' ? data.memo.trim() : ''
  return {
    ok: true,
    value: {
      name: name.value,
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
