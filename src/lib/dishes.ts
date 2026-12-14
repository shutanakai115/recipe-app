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

export function parseIngredientLines(text: string): string[] {
  const seen = new Set<string>()
  for (const line of text.split('\n')) {
    const item = line.trim()
    if (item) seen.add(item)
  }
  return [...seen]
}

export function ingredientsFromJson(json: string): string[] {
  try {
    const value: unknown = JSON.parse(json)
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

// LIKE の % と _ を文字どおりに探すためのパターン。ESCAPE '\' と組で使う
export function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
}
