import { DEFAULT_DISH_SERVINGS } from './dishes'
import { type Ingredient, type IngredientRow, ingredientToRow } from './ingredients'
import { normalizeLink } from './link'
import { parseServings } from './plans'

export const FORM_DRAFT_VERSION = 1

export type FormFields = {
  referenceUrl: string
  name: string
  tagIds: string[]
  servings: number
  servingsTouched: boolean
  rows: IngredientRow[]
  memo: string
}

export type PhotoChange<P> = { kind: 'keep' } | { kind: 'remove' } | { kind: 'new'; photo: P }

export type FormSnapshot<P> = FormFields & { photo: PhotoChange<P> }

export type SavedFields = FormFields & { version: typeof FORM_DRAFT_VERSION }

export type SavedDraft<P> = { fields: FormFields; photo: P | null }

export type NewDishStart<P> = SavedDraft<P> & { restored: boolean }

export const blankFields = (referenceUrl = ''): FormFields => ({
  referenceUrl,
  name: '',
  tagIds: [],
  servings: DEFAULT_DISH_SERVINGS,
  servingsTouched: false,
  rows: [],
  memo: '',
})

export type LoadedDish = {
  name: string
  referenceUrl: string | null
  servings: number
  ingredients: Ingredient[]
  memo: string | null
  tagIds: string[]
}

export const fieldsFromDish = (dish: LoadedDish): FormFields => ({
  referenceUrl: dish.referenceUrl ?? '',
  name: dish.name,
  tagIds: dish.tagIds,
  servings: dish.servings,
  servingsTouched: false,
  rows: dish.ingredients.map(ingredientToRow),
  memo: dish.memo ?? '',
})

export function draftOf<P>({ photo, ...fields }: FormSnapshot<P>): { fields: SavedFields; photo: P | null } {
  return { fields: { ...fields, version: FORM_DRAFT_VERSION }, photo: photo.kind === 'new' ? photo.photo : null }
}

const isText = (value: unknown): value is string => typeof value === 'string'

const isRow = (value: unknown): value is IngredientRow => {
  const row = value as Partial<Record<keyof IngredientRow, unknown>> | null
  return isText(row?.name) && isText(row.amount) && isText(row.unit)
}

export function parseSavedFields(raw: unknown): FormFields | null {
  const saved = raw as Partial<Record<keyof SavedFields, unknown>> | null
  if (saved?.version !== FORM_DRAFT_VERSION) return null
  const { referenceUrl, name, tagIds, servings, servingsTouched, rows, memo } = saved
  if (!isText(referenceUrl) || !isText(name) || !isText(memo) || typeof servingsTouched !== 'boolean') return null
  if (!Array.isArray(tagIds) || !tagIds.every(isText) || !Array.isArray(rows) || !rows.every(isRow)) return null
  const parsedServings = parseServings(servings)
  if (!parsedServings.ok) return null
  return { referenceUrl, name, tagIds, servings: parsedServings.value, servingsTouched, rows, memo }
}

const linkKey = (raw: string) => {
  const link = normalizeLink(raw)
  return link.ok ? link.url : raw
}

const hasContent = <P>({ fields, photo }: SavedDraft<P>) =>
  photo !== null || isDirty(blankFields(), { ...fields, photo: { kind: 'keep' } })

export function newDishStart<P>(saved: SavedDraft<P> | null, sharedUrl: string): NewDishStart<P> {
  if (saved && hasContent(saved) && (!sharedUrl || linkKey(sharedUrl) === linkKey(saved.fields.referenceUrl))) {
    return { ...saved, restored: true }
  }
  return { fields: blankFields(sharedUrl), photo: null, restored: false }
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((item) => b.includes(item))

const sameRows = (a: IngredientRow[], b: IngredientRow[]) =>
  a.length === b.length &&
  a.every((row, i) => row.name === b[i]!.name && row.amount === b[i]!.amount && row.unit === b[i]!.unit)

export function isDirty(initial: FormFields, current: FormSnapshot<unknown>): boolean {
  return (
    current.photo.kind !== 'keep' ||
    current.referenceUrl !== initial.referenceUrl ||
    current.name !== initial.name ||
    current.memo !== initial.memo ||
    current.servings !== initial.servings ||
    !sameSet(current.tagIds, initial.tagIds) ||
    !sameRows(current.rows, initial.rows)
  )
}
