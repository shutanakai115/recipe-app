import type { Ingredient } from './ingredients'

export type KnownIngredient = { name: string; unit: string | null; dishes: number }

export function ingredientCatalog(lists: Ingredient[][]): KnownIngredient[] {
  const byKey = new Map<string, KnownIngredient>()
  for (const list of lists) {
    const seen = new Set<string>()
    for (const { name, unit } of list) {
      const key = `${name}\u0001${unit ?? ''}`
      if (seen.has(key)) continue
      seen.add(key)
      const known = byKey.get(key) ?? { name, unit, dishes: 0 }
      known.dishes += 1
      byKey.set(key, known)
    }
  }
  return [...byKey.values()].sort((a, b) => b.dishes - a.dishes || a.name.localeCompare(b.name, 'ja'))
}

const searchKey = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s+/g, '')

export const SUGGEST_LIMIT = 5

export function suggestIngredients(
  catalog: KnownIngredient[],
  typed: string,
  alreadyListed: string[] = [],
  limit = SUGGEST_LIMIT,
): KnownIngredient[] {
  const text = typed.normalize('NFKC').trim()
  if (!text || /[\d\s]/.test(text)) return []
  const query = searchKey(text)
  const listed = new Set(alreadyListed.map(searchKey))
  const candidates = catalog.filter((k) => !listed.has(searchKey(k.name)) && searchKey(k.name).includes(query))
  const head = candidates.filter((k) => searchKey(k.name).startsWith(query))
  const rest = candidates.filter((k) => !searchKey(k.name).startsWith(query))
  return [...head, ...rest].slice(0, limit)
}
