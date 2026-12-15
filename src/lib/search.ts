import type { Tag } from './tags'

export function foldKana(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
}

export const searchWords = (text: string) => foldKana(text).split(/\s+/).filter(Boolean)

export function dishSearchText(parts: (string | null | undefined)[]): string {
  return foldKana(parts.filter((p): p is string => !!p).join('\n'))
}

export type Searchable = { searchText: string; tagIds: string[] }

export function filterDishes<T extends Searchable>(dishes: T[], words: string[], tagIds: string[]): T[] {
  return dishes.filter(
    (d) => words.every((w) => d.searchText.includes(w)) && tagIds.every((id) => d.tagIds.includes(id)),
  )
}

export function tagCandidates<T extends Tag>(tags: T[], input: string, selected: string[], limit = 6): T[] {
  const word = foldKana(input.trim())
  if (!word) return []
  const hits = tags.filter((t) => !selected.includes(t.id) && foldKana(t.name).includes(word))
  return [...hits.filter((t) => foldKana(t.name).startsWith(word)), ...hits.filter((t) => !foldKana(t.name).startsWith(word))].slice(0, limit)
}

export function frequentTags<T extends Tag & { uses: number }>(tags: T[], selected: string[], limit = 10): T[] {
  return tags
    .map((tag, i) => ({ tag, i }))
    .filter(({ tag }) => tag.uses > 0 && !selected.includes(tag.id))
    .sort((a, b) => b.tag.uses - a.tag.uses || a.i - b.i)
    .slice(0, limit)
    .map(({ tag }) => tag)
}
