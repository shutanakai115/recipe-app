import { type DishDraft, type RegisteredDish, findRegistered } from './dish-draft'
import { DISH_NAME_MAX, type DishInput, type DishRequest, parseDishInput } from './dishes'
import type { Validation } from './log-input'
import { normalizeLink } from './link'
import type { MuseRow } from './muse-csv'

export type ImportStatus = { kind: 'new'; name: string } | { kind: 'registered' } | { kind: 'repeat' }

export type ImportItem = MuseRow & { at: number; status: ImportStatus }

const sameText = (text: string) => text.replace(/\s+/g, ' ').trim()

const SUFFIXED = /(.+)（[^（）]+）$/

function isSameName(registered: string, name: string): boolean {
  if (registered === name) return true
  const suffixed = SUFFIXED.exec(registered)
  if (!suffixed) return false
  const base = suffixed[1]!
  return base === name || (registered.length === DISH_NAME_MAX && name.startsWith(base))
}

const linkKey = (url: string | null) => {
  const link = normalizeLink(url ?? '')
  return link.ok ? link.url : ''
}

function byLink(dishes: RegisteredDish[]): Map<string, RegisteredDish[]> {
  const groups = new Map<string, RegisteredDish[]>()
  for (const dish of dishes) {
    const key = linkKey(dish.referenceUrl)
    groups.set(key, [...(groups.get(key) ?? []), dish])
  }
  return groups
}

function isRegistered(groups: Map<string, RegisteredDish[]>, draft: DishDraft): boolean {
  const name = sameText(draft.name ?? '')
  const key = linkKey(draft.referenceUrl)
  const pool = groups.get(key) ?? []
  const sameLink = key ? findRegistered(pool, key, '') : pool
  return sameLink.some((dish) => !name || isSameName(sameText(dish.name), name))
}

// Instagram user names are at most 30 characters
const HANDLE_MAX = 30

const withSuffix = (name: string, suffix: string) => `${name.slice(0, DISH_NAME_MAX - suffix.length)}${suffix}`

function freeName(name: string, author: string | null, taken: Set<string>): string {
  const tries = [withSuffix(name, ''), ...(author ? [withSuffix(name, `（@${author.slice(0, HANDLE_MAX)}）`)] : [])]
  const free = tries.find((t) => !taken.has(t))
  if (free !== undefined) return free
  for (let n = 2; ; n++) {
    const numbered = withSuffix(name, `（${n}）`)
    if (!taken.has(numbered)) return numbered
  }
}

export function planImport(rows: MuseRow[], existing: RegisteredDish[]): ImportItem[] {
  const groups = byLink(existing)
  const taken = new Set(existing.map((dish) => sameText(dish.name)))
  const seen = new Set<string>()
  return rows.map((row, at) => {
    const name = sameText(row.draft.name ?? '')
    const key = `${linkKey(row.draft.referenceUrl)}\n${name}`
    if (isRegistered(groups, row.draft)) return { ...row, at, status: { kind: 'registered' } }
    if (seen.has(key)) return { ...row, at, status: { kind: 'repeat' } }
    seen.add(key)
    const final = name && freeName(name, row.author, taken)
    taken.add(final)
    return { ...row, at, status: { kind: 'new', name: final } }
  })
}

export const isImportable = (item: ImportItem) => item.status.kind === 'new'

export type CourseGroup = { tagId: string | null; items: ImportItem[] }

export function groupByCourse(items: ImportItem[], courseIds: string[]): CourseGroup[] {
  const first = (item: ImportItem) => item.draft.tagIds.find((id) => courseIds.includes(id)) ?? null
  return [...courseIds, null]
    .map((tagId) => ({ tagId, items: items.filter((item) => first(item) === tagId) }))
    .filter((group) => group.items.length > 0)
}

export const startChecks = (items: ImportItem[]) => new Set(items.filter(isImportable).map((item) => item.at))

export function allChecked(items: ImportItem[], checked: Set<number>): boolean {
  const importable = items.filter(isImportable)
  return importable.length > 0 && importable.every((item) => checked.has(item.at))
}

export function setChecks(items: ImportItem[], checked: Set<number>, on: boolean): Set<number> {
  const next = new Set(checked)
  for (const item of items.filter(isImportable)) {
    if (on) next.add(item.at)
    else next.delete(item.at)
  }
  return next
}

export const toImport = (items: ImportItem[], checked: Set<number>) =>
  items.filter((item) => isImportable(item) && checked.has(item.at))

export function importRequest({ draft, status }: ImportItem): DishRequest {
  return {
    name: status.kind === 'new' ? status.name : '',
    referenceUrl: draft.referenceUrl ?? '',
    ...(draft.servings === null ? {} : { servings: draft.servings }),
    ingredients: draft.ingredients,
    memo: draft.memo ?? '',
    tagIds: draft.tagIds,
  }
}

export const IMPORT_CHUNK = 50

export function chunk<T>(list: T[], size: number): T[][] {
  const parts: T[][] = []
  for (let i = 0; i < list.length; i += size) parts.push(list.slice(i, i + size))
  return parts
}

export function parseDishImport(raw: unknown): Validation<DishInput[]> {
  const list = (raw as { dishes?: unknown } | null | undefined)?.dishes
  if (!Array.isArray(list) || list.length === 0) return { ok: false, error: '取り込む料理がありません' }
  if (list.length > IMPORT_CHUNK) return { ok: false, error: `一度に取り込めるのは${IMPORT_CHUNK}件までです` }
  const dishes: DishInput[] = []
  for (const [i, value] of list.entries()) {
    const dish = parseDishInput(value)
    if (!dish.ok) return { ok: false, error: `${i + 1}件目: ${dish.error}` }
    dishes.push(dish.value)
  }
  return { ok: true, value: dishes }
}

export function notYetSaved(dishes: DishInput[], saved: Pick<RegisteredDish, 'name' | 'referenceUrl'>[]): DishInput[] {
  const keyOf = (dish: Pick<RegisteredDish, 'name' | 'referenceUrl'>) =>
    dish.name ? `name\n${dish.name}` : `link\n${dish.referenceUrl ?? ''}`
  const seen = new Set(saved.map(keyOf))
  return dishes.filter((dish) => {
    const key = keyOf(dish)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export const BULK_IMPORT_BELOW = 10

export const offersBulkImport = (dishCount: number) => dishCount < BULK_IMPORT_BELOW
