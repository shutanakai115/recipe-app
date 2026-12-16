import { type DishDraft, type DraftState, fillDraft } from './dish-draft'

type DraftPart = 'name' | 'photo' | 'tags' | 'servings' | 'ingredients' | 'memo'

const LABELS: Record<DraftPart, string> = {
  name: '料理名',
  photo: '写真',
  tags: '品目',
  servings: '何人分',
  ingredients: '材料',
  memo: '作り方',
}

export type ImportNote = { text: string; filled: boolean }

const listOf = (parts: DraftPart[]) => parts.map((part) => LABELS[part]).join('・')

export function importNote(draft: DishDraft | null, before: DraftState, photoFetched: boolean): ImportNote | null {
  if (!draft) return { text: 'このリンクからは料理名や写真を読めませんでした。リンクだけでも登録できます', filled: false }
  const fill = fillDraft(before, draft)
  const given: Record<DraftPart, boolean> = {
    name: fill.name !== undefined,
    photo: fill.imageUrl !== undefined && photoFetched,
    tags: fill.tagIds !== undefined,
    servings: fill.servings !== undefined,
    ingredients: fill.ingredients !== undefined,
    memo: fill.memo !== undefined,
  }
  const stillEmpty: Partial<Record<DraftPart, boolean>> = {
    name: !before.name.trim() && !given.name,
    photo: !before.hasPhoto && !draft.imageUrl,
    ingredients: before.ingredientCount === 0 && !given.ingredients,
    memo: !before.memo.trim() && !given.memo,
  }
  const parts = Object.keys(LABELS) as DraftPart[]
  const filled = parts.filter((part) => given[part])
  const missing = parts.filter((part) => stillEmpty[part])
  const sentences: string[] = []
  if (filled.length > 0) sentences.push(`リンクから${listOf(filled)}を入れました`)
  if (missing.length > 0) sentences.push(`${listOf(missing)}はこのページから読めませんでした`)
  if (draft.missingReason === 'cookpad-without-recipe' && (stillEmpty.ingredients || stillEmpty.memo))
    sentences.push('クックパッドのプレミアムのレシピなら、材料と作り方は会員にしか見えません')
  return sentences.length > 0 ? { text: sentences.join('。'), filled: filled.length > 0 } : null
}
