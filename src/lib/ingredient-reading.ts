import { type Ingredient, normalizeUnit, parseIngredientList, parseIngredientText } from './ingredients.ts'
import { ReadLimitError } from './read-quota.ts'

export const INGREDIENT_TEXT_MAX = 4000

export function readExtracted(raw: unknown): Ingredient[] | null {
  let value = raw
  if (typeof value === 'string') {
    const body = value.replace(/```(?:json)?/g, '')
    try {
      value = JSON.parse(body)
    } catch {}
  }
  const list = Array.isArray(value) ? value : (value as { ingredients?: unknown } | null | undefined)?.ingredients
  if (!Array.isArray(list)) return null
  const parsed = parseIngredientList(list)
  return parsed.ok ? parsed.value : null
}

const SEPARATED = /[、,。・;]|(?<!\d)\/|\/(?!\d)|各/
const AMOUNT = /\d(?:[\d.\/~〜と\s]*\d)?/g
const JOINED = /[^\d\s]と[^\d]/
export const needsReading = (text: string) => {
  const t = text.normalize('NFKC').trim()
  return t.includes('\n') || SEPARATED.test(t) || JOINED.test(t) || [...t.matchAll(AMOUNT)].length > 1
}

const SEGMENT = /[、,;。]|(?<!\d)\/|\/(?!\d)/
const AMOUNT_ONLY = /^(?:\d|(?:大さじ|小さじ|大|小|カップ)\s*\d|(?:少々|適量|適宜|少量|お好みで)$)/
function segmentsOf(text: string): string[] {
  const lines = text
    .normalize('NFKC')
    .split('\n')
    .map((line) => line.trim())
  const joined: string[] = []
  for (const line of lines) {
    const previous = joined.at(-1)
    if (previous !== undefined && !/\d/.test(previous) && AMOUNT_ONLY.test(line)) joined[joined.length - 1] = `${previous} ${line}`
    else joined.push(line)
  }
  return joined.flatMap((line) => line.split(SEGMENT))
}

const cents = (n: number) => Math.round(n * 100)
const KANJI_DIGITS = '一二三四五六七八九'
const kanjiNumber = (k: string) => {
  const [tens, ones] = k.includes('十') ? k.split('十') : ['', k]
  const digit = (c: string | undefined) => KANJI_DIGITS.indexOf(c ?? '') + 1
  return k.includes('十') ? (tens ? digit(tens) : 1) * 10 + (ones ? digit(ones) : 0) : digit(ones)
}
const KANA_NUMBERS: [string, number][] = [
  ['ひと', 1],
  ['ふた', 2],
  ['みっ', 3],
  ['よっ', 4],
  ['いつ', 5],
]
function numbersIn(segment: string): Set<number> {
  const values = new Set<number>()
  for (const m of segment.matchAll(/\d+(?:\.\d+)?/g)) values.add(cents(Number(m[0])))
  for (const m of segment.matchAll(/(\d+)\/(\d+)/g)) values.add(cents(Number(m[1]) / Number(m[2])))
  for (const m of segment.matchAll(/(\d+)(?:\s*と\s*|\s+)(\d+)\/(\d+)/g)) values.add(cents(Number(m[1]) + Number(m[2]) / Number(m[3])))
  for (const m of segment.matchAll(/(\d+)分の(\d+)/g)) values.add(cents(Number(m[2]) / Number(m[1])))
  for (const m of segment.matchAll(/[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九]/g)) values.add(cents(kanjiNumber(m[0])))
  if (segment.includes('半')) values.add(cents(0.5))
  for (const [kana, n] of KANA_NUMBERS) if (segment.includes(kana)) values.add(cents(n))
  return values
}

const compact = (text: string) => text.normalize('NFKC').replace(/\s/g, '')

const unitIn = (segment: string, unit: string) =>
  compact(segment).includes(unit) ||
  segment.split(/[\d\s.\/〜~\-–()]/).some((word) => normalizeUnit(word) === normalizeUnit(unit))

export function isGroundedIn(segment: string, i: Ingredient): boolean {
  return (
    compact(segment).includes(compact(i.name)) &&
    (i.amount === null || numbersIn(segment).has(cents(i.amount))) &&
    (i.unit === null || unitIn(segment, i.unit))
  )
}

export type ReadFailure = 'failed' | 'unreadable' | 'ungrounded' | 'tooLong' | 'minuteLimit' | 'dayLimit'
export type ReadResult =
  | { ok: true; ingredients: Ingredient[]; fromText: string[]; discarded: string[] }
  | { ok: false; reason: ReadFailure }

export type Ask = (text: string) => Promise<unknown>

export async function readIngredientText(text: string, ask: Ask): Promise<ReadResult> {
  let raw: unknown
  try {
    raw = await ask(text)
  } catch (error) {
    if (error instanceof ReadLimitError) return { ok: false, reason: error.limit === 'day' ? 'dayLimit' : 'minuteLimit' }
    return { ok: false, reason: 'failed' }
  }
  const read = readExtracted(raw)
  if (!read) return { ok: false, reason: 'unreadable' }
  const segments = segmentsOf(text)
  const groundOf = (i: Ingredient) => segments.find((segment) => isGroundedIn(segment, i))
  const used = new Set(read.map(groundOf))
  const fromText: string[] = []
  const discarded: string[] = []
  const ingredients = read.flatMap((i) => {
    if (groundOf(i) !== undefined) return [i]
    const fresh = segments.filter((s) => !used.has(s) && compact(s).includes(compact(i.name)))
    if (fresh.length === 0) {
      discarded.push(i.name)
      return []
    }
    fromText.push(i.name)
    for (const s of fresh) used.add(s)
    return fresh.flatMap(parseIngredientText)
  })
  if (read.length > 0 && ingredients.length === 0) return { ok: false, reason: 'ungrounded' }
  return { ok: true, ingredients, fromText, discarded }
}

export async function splitIngredientText(text: string, ask: Ask | null): Promise<ReadResult> {
  if (!ask || !needsReading(text)) return { ok: true, ingredients: parseIngredientText(text), fromText: [], discarded: [] }
  if (text.length > INGREDIENT_TEXT_MAX) return { ok: false, reason: 'tooLong' }
  return readIngredientText(text, ask)
}
