import type { Tag } from './tags'

// 料理の検索。言葉(料理名・材料・メモ・コメント)とタグの絞り込み。献立に追加するシートと料理の一覧で同じ規則を使う

// 比べる前のそろえ方。全角・半角(NFKC)、大文字・小文字、カタカナ→ひらがなをそろえる(「ナス」で「なす」も当たる)
export function foldKana(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
}

// 検索欄の言葉。空白で分け、どれも当たる料理だけを残す
export const searchWords = (text: string) => foldKana(text).split(/\s+/).filter(Boolean)

// 料理を探す文字(料理名・材料の名前・メモ・コメントを改行でつないで、そろえたもの)
export function dishSearchText(parts: (string | null | undefined)[]): string {
  return foldKana(parts.filter((p): p is string => !!p).join('\n'))
}

export type Searchable = { searchText: string; tagIds: string[] }

// 言葉はどれも含み、選んだタグはどれも付いている料理
export function filterDishes<T extends Searchable>(dishes: T[], words: string[], tagIds: string[]): T[] {
  return dishes.filter(
    (d) => words.every((w) => d.searchText.includes(w)) && tagIds.every((id) => d.tagIds.includes(id)),
  )
}

// 検索欄に打った文字に合うタグの候補。名前の頭が合う物を先に、選んだタグは出さない
export function tagCandidates<T extends Tag>(tags: T[], input: string, selected: string[], limit = 6): T[] {
  const word = foldKana(input.trim())
  if (!word) return []
  const hits = tags.filter((t) => !selected.includes(t.id) && foldKana(t.name).includes(word))
  return [...hits.filter((t) => foldKana(t.name).startsWith(word)), ...hits.filter((t) => !foldKana(t.name).startsWith(word))].slice(0, limit)
}

// 欄の下に並べる、よく使うタグ。使った数の多い順(同じなら元の並び)、選んだタグと一度も使っていないタグは出さない
export function frequentTags<T extends Tag & { uses: number }>(tags: T[], selected: string[], limit = 10): T[] {
  return tags
    .map((tag, i) => ({ tag, i }))
    .filter(({ tag }) => tag.uses > 0 && !selected.includes(tag.id))
    .sort((a, b) => b.tag.uses - a.tag.uses || a.i - b.i)
    .slice(0, limit)
    .map(({ tag }) => tag)
}
