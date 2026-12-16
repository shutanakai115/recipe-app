import type { Validation } from './log-input'

export type Ingredient = { name: string; amount: number | null; unit: string | null; note?: string }

const NUMBER = String.raw`\d+(?:\.\d+)?(?:\s*と\s*\d+/\d+|\s+\d+/\d+|/\d+)?`
const AMOUNT = String.raw`${NUMBER}(?:\s*[~〜\-–]\s*${NUMBER})?`

const PREFIX_UNITS = ['計量カップ', '大さじ', '小さじ', '大匙', '小匙', 'カップ']
const SUFFIX_UNITS = [
  'リットル', 'グラム', 'パック', 'ブロック', 'かけら', 'つまみ', 'カップ',
  'kg', 'mg', 'ml', 'cc', 'cm', 'g', 'l',
  '切れ', 'かけ', '個', '本', '枚', '片', '玉', '束', '袋', '丁', '尾', '匹', '株', '房', '缶', '合', '杯', '粒', '枝', '箱', '膳', '振り', '滴', '節', '把', 'さく', '切', 'コ', 'ヶ', 'ケ', 'こ',
]
const WORD_AMOUNTS: Record<string, { amount: number | null; unit: string }> = {
  少々: { amount: null, unit: '少々' },
  適量: { amount: null, unit: '適量' },
  適宜: { amount: null, unit: '適宜' },
  少量: { amount: null, unit: '少量' },
  少し: { amount: null, unit: '少し' },
  お好みで: { amount: null, unit: 'お好みで' },
  好みで: { amount: null, unit: 'お好みで' },
  ひとかけら: { amount: 1, unit: 'かけ' },
  ひとかけ: { amount: 1, unit: 'かけ' },
  ひとつまみ: { amount: 1, unit: 'つまみ' },
  ひとつかみ: { amount: 1, unit: 'つかみ' },
  ひと切れ: { amount: 1, unit: '切れ' },
  半分: { amount: 0.5, unit: '' },
}

const UNIT_SPELLINGS: Record<string, string> = {
  cc: 'ml',
  l: 'L',
  リットル: 'L',
  グラム: 'g',
  大匙: '大さじ',
  小匙: '小さじ',
  大: '大さじ',
  小: '小さじ',
  計量カップ: 'カップ',
  かけら: 'かけ',
  切: '切れ',
  コ: '個',
  ヶ: '個',
  ケ: '個',
  こ: '個',
}

export function normalizeUnit(unit: string | null): string | null {
  const text = unit?.normalize('NFKC').trim() ?? ''
  if (!text) return null
  const spelled = /^[a-z]+$/i.test(text) ? text.toLowerCase() : text
  return UNIT_SPELLINGS[spelled] ?? spelled
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const alternatives = (list: string[]) => list.map(escape).join('|')

const SUFFIX_RE = new RegExp(
  String.raw`^(.*?)\s*(?:([大中小])\s*)?(${AMOUNT}|半)\s*(?:(${alternatives(SUFFIX_UNITS)})(?:\s*と\s*(\d+/\d+))?)?\s*分?\s*(?:程度|ほど|くらい|ぐらい|位|強|弱)?$`,
  'i',
)
const PREFIX_RE = new RegExp(
  String.raw`^(.*?)\s*(${alternatives(PREFIX_UNITS)})\s*(${AMOUNT}|半)\s*杯?\s*(?:程度|ほど|くらい|ぐらい|位|強|弱)?$`,
)
const WORD_RE = new RegExp(String.raw`^(.*?)\s*(${alternatives(Object.keys(WORD_AMOUNTS).sort((a, b) => b.length - a.length))})$`)

function parseNumber(text: string): number | null {
  const t = text.trim()
  if (t === '半') return 0.5
  const mixed = /^(\d+(?:\.\d+)?)(?:\s*と\s*|\s+)(\d+)\/(\d+)$/.exec(t)
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3])
  const fraction = /^(\d+)\/(\d+)$/.exec(t)
  if (fraction) return Number(fraction[2]) === 0 ? null : Number(fraction[1]) / Number(fraction[2])
  return /^\d+(?:\.\d+)?$/.test(t) ? Number(t) : null
}

function parseAmountRange(text: string): number | null {
  const parts = text.split(/\s*[~〜\-–]\s*(?=\d)/)
  const values = parts.map(parseNumber)
  if (values.some((v) => v === null)) return null
  const max = Math.max(...(values as number[]))
  return Number.isFinite(max) && max > 0 ? max : null
}

function normalizeText(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[⁄∕]/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripMarks(text: string): string {
  return text
    .replace(/^[・●◎○◯☆★■□◆◇▪▫※*•\-–—]+\s*/, '')
    .replace(/\s*(?:…+|\.{2,}|・{2,}|‥+|:)\s*/g, ' ')
    .trim()
}

function takeNotes(text: string): { rest: string; notes: string[] } {
  const notes: string[] = []
  const rest = text.replace(/\(([^()]*)\)/g, (_, inner: string) => {
    if (inner.trim()) notes.push(inner.trim())
    return ' '
  })
  return { rest: rest.replace(/\s+/g, ' ').trim(), notes }
}

type Split = { name: string; amount: number | null; unit: string | null; size?: string }

function splitAmount(text: string): Split | null {
  const word = WORD_RE.exec(text)
  if (word && word[1]!.trim()) {
    const w = WORD_AMOUNTS[word[2]!]!
    return { name: word[1]!, amount: w.amount, unit: w.unit || null }
  }
  const prefix = PREFIX_RE.exec(text)
  if (prefix && prefix[1]!.trim()) {
    const amount = parseAmountRange(prefix[3]!)
    if (amount !== null) return { name: prefix[1]!, amount, unit: normalizeUnit(prefix[2]!) }
  }
  const suffix = SUFFIX_RE.exec(text)
  if (suffix && suffix[1]!.trim() && !PREFIX_UNITS.includes(suffix[1]!.trim())) {
    if (suffix[3] === '半' && !suffix[4]) return null
    const amount = parseAmountRange(suffix[5] ? `${suffix[3]}と${suffix[5]}` : suffix[3]!)
    if (amount !== null) {
      const unit = normalizeUnit(suffix[4] ?? null) ?? (suffix[2] ? '個' : null)
      return { name: suffix[1]!, amount, unit, size: suffix[2] }
    }
  }
  return null
}

const cleanName = (name: string) => name.replace(/[\s・:、,]+$/, '').trim()

const EACH_RE = /^(.+?)\s*各$/
const namesBeforeEach = (name: string) => EACH_RE.exec(name)?.[1]!.split(/[・、,]/)

function listedIn(note: string): Split[] | null {
  const items = note.split(/[、,]/)
  if (items.length < 2) return null
  const rows: Split[] = []
  let waiting: string[] = []
  for (const item of items) {
    const split = splitAmount(item.trim())
    if (!split) {
      waiting.push(item)
      continue
    }
    const shared = namesBeforeEach(split.name)
    if (!shared && waiting.length > 0) return null
    for (const name of [...waiting, ...(shared ?? [split.name])]) rows.push({ ...split, name })
    waiting = []
  }
  return waiting.length === 0 ? rows : null
}

function rowsOf(split: Split, notes: string[], fallbackName: string): Ingredient[] {
  const allNotes = split.size ? [split.size, ...notes] : notes
  const names = namesBeforeEach(split.name) ?? [split.name]
  return names.map((name) => {
    const ingredient: Ingredient = { name: cleanName(name) || fallbackName, amount: split.amount, unit: split.unit }
    return allNotes.length > 0 ? { ...ingredient, note: allNotes.join('・') } : ingredient
  })
}

export function parseIngredientLine(raw: string): Ingredient[] {
  const text = normalizeText(raw)
  if (!text) return []
  const body = stripMarks(text)
  if (!body) return [{ name: text, amount: null, unit: null }]
  const { rest, notes } = takeNotes(body)
  if (!rest) return [{ name: body, amount: null, unit: null }]

  const split = splitAmount(rest)
  if (split) return rowsOf(split, notes, rest)
  const listed = notes.length === 1 ? listedIn(notes[0]!) : null
  if (listed) return listed.flatMap((row) => rowsOf(row, [cleanName(rest)], rest))
  const index = notes.findIndex((n) => splitAmount(`x ${n}`)?.amount != null)
  if (index >= 0) {
    const inner = splitAmount(`x ${notes[index]}`)!
    return rowsOf({ name: rest, amount: inner.amount, unit: inner.unit }, notes.toSpliced(index, 1), rest)
  }
  return rowsOf({ name: rest, amount: null, unit: null }, notes, rest)
}

export function parseIngredientText(text: string): Ingredient[] {
  return text.split(/\r?\n/).flatMap(parseIngredientLine)
}

export function parseAmountText(text: string): Validation<number | null> {
  const t = normalizeText(text)
  if (!t) return { ok: true, value: null }
  const value = parseAmountRange(t)
  return value === null ? { ok: false, error: `量「${text.trim()}」が読めません` } : { ok: true, value }
}

const FRACTIONS: [number, string][] = [
  [1 / 4, '1/4'],
  [1 / 3, '1/3'],
  [1 / 2, '1/2'],
  [2 / 3, '2/3'],
  [3 / 4, '3/4'],
]

export function formatAmount(amount: number): string {
  const whole = Math.floor(amount + 1e-9)
  const rest = amount - whole
  if (rest < 1e-6) return String(whole)
  const fraction = FRACTIONS.find(([v]) => Math.abs(v - rest) < 1e-3)
  if (fraction) return whole > 0 ? `${whole}と${fraction[1]}` : fraction[1]
  return String(Number(amount.toFixed(2)))
}

const LEADING_UNITS = new Set(['大さじ', '小さじ'])

export function amountLabel(amount: number | null, unit: string | null): string {
  if (amount === null) return unit ?? ''
  const value = formatAmount(amount)
  if (!unit) return value
  return LEADING_UNITS.has(unit) ? `${unit}${value}` : `${value}${unit}`
}

export function ingredientLabel(i: Ingredient): string {
  const amount = amountLabel(i.amount, i.unit)
  return [i.name, amount].filter(Boolean).join(' ') + (i.note ? `(${i.note})` : '')
}

function stepOf(unit: string | null): number {
  if (unit === 'g' || unit === 'ml' || unit === 'mg' || unit === 'cm') return 1
  if (unit === 'kg' || unit === 'L') return 0.1
  if (unit === '大さじ' || unit === 'カップ') return 0.5
  return 0.25
}

export function roundAmount(amount: number, unit: string | null): number {
  const step = stepOf(unit)
  const rounded = Math.max(step, Math.round(amount / step) * step)
  return Number(rounded.toFixed(4))
}

export const lineKey = (name: string, unit: string | null, hasAmount: boolean) =>
  `${name}\u0001${unit ?? ''}\u0001${hasAmount ? 'n' : 'x'}`

export function scaleAmount(amount: number | null, planServings: number, dishServings: number): number | null {
  if (amount === null) return null
  return (amount * planServings) / Math.max(1, dishServings)
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

export const INGREDIENT_NAME_MAX = 50
export const INGREDIENT_UNIT_MAX = 10
export const INGREDIENTS_MAX = 60
const AMOUNT_MAX = 100_000

function toIngredients(value: unknown): Ingredient[] {
  if (typeof value === 'string') return parseIngredientLine(value)
  if (!isRecord(value) || typeof value.name !== 'string') return []
  const name = value.name.replace(/\s+/g, ' ').trim()
  if (!name) return []
  const amount =
    typeof value.amount === 'number' && Number.isFinite(value.amount) && value.amount > 0 ? value.amount : null
  const unit = typeof value.unit === 'string' ? normalizeUnit(value.unit) : null
  const note = typeof value.note === 'string' ? value.note.trim() : ''
  return [note ? { name, amount, unit, note } : { name, amount, unit }]
}

export function readIngredients(json: string): Ingredient[] {
  try {
    const value: unknown = JSON.parse(json)
    if (!Array.isArray(value)) return []
    return value.flatMap(toIngredients)
  } catch {
    return []
  }
}

const sameIngredient = (a: Ingredient, b: Ingredient) =>
  a.name === b.name && a.amount === b.amount && a.unit === b.unit && (a.note ?? '') === (b.note ?? '')

export function parseIngredientList(raw: unknown): Validation<Ingredient[]> {
  if (raw === undefined) return { ok: true, value: [] }
  if (!Array.isArray(raw)) return { ok: false, error: '材料が読めませんでした' }
  const list: Ingredient[] = []
  for (const ingredient of raw.flatMap(toIngredients)) {
    if (ingredient.name.length > INGREDIENT_NAME_MAX) {
      return { ok: false, error: `材料の名前は${INGREDIENT_NAME_MAX}文字までです` }
    }
    if ((ingredient.unit?.length ?? 0) > INGREDIENT_UNIT_MAX) {
      return { ok: false, error: `単位は${INGREDIENT_UNIT_MAX}文字までです` }
    }
    if ((ingredient.note?.length ?? 0) > INGREDIENT_NAME_MAX) {
      return { ok: false, error: `書き添えは${INGREDIENT_NAME_MAX}文字までです` }
    }
    if (ingredient.amount !== null && ingredient.amount > AMOUNT_MAX) {
      return { ok: false, error: '量が大きすぎます' }
    }
    if (!list.some((i) => sameIngredient(i, ingredient))) list.push(ingredient)
  }
  if (list.length > INGREDIENTS_MAX) return { ok: false, error: `材料は${INGREDIENTS_MAX}行までです` }
  return { ok: true, value: list }
}

export type IngredientRow = { name: string; amount: string; unit: string }

export function ingredientToRow(i: Ingredient): IngredientRow {
  return {
    name: i.note ? `${i.name}(${i.note})` : i.name,
    amount: i.amount === null ? '' : formatAmount(i.amount),
    unit: i.unit ?? '',
  }
}

export function rowsToIngredients(rows: IngredientRow[]): Validation<Ingredient[]> {
  const list: Ingredient[] = []
  for (const row of rows) {
    const { rest, notes } = takeNotes(normalizeText(row.name))
    const name = rest || normalizeText(row.name)
    if (!name) continue
    const amount = parseAmountText(row.amount)
    if (!amount.ok) return { ok: false, error: `${name}の${amount.error}` }
    const ingredient: Ingredient = { name, amount: amount.value, unit: normalizeUnit(row.unit) }
    list.push(notes.length > 0 ? { ...ingredient, note: notes.join('・') } : ingredient)
  }
  return { ok: true, value: list }
}
