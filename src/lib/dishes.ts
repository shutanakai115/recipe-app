import { type Ingredient, parseIngredientList } from './ingredients'
import { type Validation, parseReferenceUrl } from './log-input'
import { parseServings } from './plans'
import { DISLIKED_TAG_NAME, LIKED_TAG_NAMES, parseTagIds } from './tags'

// liked は「また食べたい・お気に入りが多い順」。前の版の URL の ?sort=rating も liked として読む
export const SORT_KEYS = ['liked', 'stale', 'count'] as const
export type SortKey = (typeof SORT_KEYS)[number]

// q は検索欄の言葉、tags は絞り込みのタグの id(カンマ区切り)、cook はその人が作った記録のある料理だけに絞る
export type DishesSearch = { sort?: SortKey; q?: string; tags?: string; cook?: string }

export function parseDishesSearch(search: Record<string, unknown>): DishesSearch {
  const sort = search.sort === 'rating' ? 'liked' : SORT_KEYS.find((k) => k === search.sort)
  const q = typeof search.q === 'string' && search.q.trim() ? search.q.trim() : undefined
  const tags = typeof search.tags === 'string' && search.tags ? search.tags : undefined
  const cook = typeof search.cook === 'string' && search.cook ? search.cook : undefined
  return {
    ...(sort ? { sort } : {}),
    ...(q ? { q } : {}),
    ...(tags ? { tags } : {}),
    ...(cook ? { cook } : {}),
  }
}

export const tagIdsOf = (search: Pick<DishesSearch, 'tags'>) => (search.tags ? search.tags.split(',').filter(Boolean) : [])

// 料理に付いた反応の数。記録ごと・一人ずつ付けたタグを、タグごとに数える
export type ReactionCount = { tagId: string; name: string; count: number }

export type ReactionSummary = {
  reactions: ReactionCount[]
  // また食べたい・お気に入りの数
  liked: number
  // 苦手が1つでも付いているか
  disliked: boolean
}

export function summarizeReactions(rows: { tagId: string; name: string }[]): ReactionSummary {
  const counts = new Map<string, ReactionCount>()
  for (const { tagId, name } of rows) {
    const current = counts.get(tagId) ?? { tagId, name, count: 0 }
    current.count++
    counts.set(tagId, current)
  }
  const reactions = [...counts.values()]
  return {
    reactions,
    liked: reactions.filter((r) => LIKED_TAG_NAMES.includes(r.name)).reduce((n, r) => n + r.count, 0),
    disliked: reactions.some((r) => r.name === DISLIKED_TAG_NAME),
  }
}

// 並べるのに使う所
type Rankable = { name: string; count: number; lastCookedOn: string | null; liked: number }

type Compare = (a: Rankable, b: Rankable) => number

const byLikedDesc: Compare = (a, b) => b.liked - a.liked
const byCountDesc: Compare = (a, b) => b.count - a.count
const byLastAsc: Compare = (a, b) => (a.lastCookedOn ?? '').localeCompare(b.lastCookedOn ?? '')
const byName: Compare = (a, b) => a.name.localeCompare(b.name, 'ja')

const comparators: Record<SortKey, Compare[]> = {
  liked: [byLikedDesc, byCountDesc, byName],
  stale: [byLastAsc, byLikedDesc, byName],
  count: [byCountDesc, byLikedDesc, byName],
}

// 記録0件(未記録)の料理はどの並びでも末尾(名前順)
export function rankDishes<T extends Rankable>(dishes: T[], sort: SortKey = 'liked'): T[] {
  const order = comparators[sort]
  const compare: Compare = (a, b) => {
    for (const c of order) {
      const d = c(a, b)
      if (d !== 0) return d
    }
    return 0
  }
  return [
    ...dishes.filter((d) => d.count > 0).sort(compare),
    ...dishes.filter((d) => d.count === 0).sort(byName),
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
  // 品目のタグ(主食・主菜など)
  tagIds: string[]
}

// 画面から送る形。名前と材料は任意、何人分は省くと2人分
export type DishRequest = {
  name?: string
  referenceUrl: string
  servings?: number
  ingredients: Ingredient[]
  memo: string
  tagIds?: string[]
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
  const tagIds = parseTagIds(data.tagIds)
  if (!tagIds.ok) return tagIds
  return {
    ok: true,
    value: {
      name,
      referenceUrl: url.value,
      servings: servings.value,
      ingredients: ingredients.value,
      memo: memo || null,
      tagIds: tagIds.value,
    },
  }
}
