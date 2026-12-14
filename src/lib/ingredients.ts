import type { Validation } from './log-input'

// 材料の1行。量は分数も小数で持つ(1/2 → 0.5)。「少々」「適量」のように量の無いものは amount を null にして unit にその語を置く
export type Ingredient = { name: string; amount: number | null; unit: string | null; note?: string }

// 量の数字。「1と1/2」「1 1/2」「1/2」「1.5」「2」
const NUMBER = String.raw`\d+(?:\.\d+)?(?:\s*と\s*\d+/\d+|\s+\d+/\d+|/\d+)?`
// 「2〜3個」のような幅は、多い方を取る(買い足りなくならないように)
const AMOUNT = String.raw`${NUMBER}(?:\s*[~〜\-–]\s*${NUMBER})?`

// 数字の前に置く単位(大さじ2)。大・小だけのときは数字が続く場合に限る(大1 = 大さじ1)
const PREFIX_UNITS = ['計量カップ', '大さじ', '小さじ', '大匙', '小匙', 'カップ', '大', '小']
// 数字のあとに置く単位(200g・2個)。長いものから当てる
const SUFFIX_UNITS = [
  'リットル', 'グラム', 'パック', 'ブロック', 'かけら', 'つまみ', 'カップ',
  'kg', 'mg', 'ml', 'cc', 'cm', 'g', 'l',
  '切れ', 'かけ', '個', '本', '枚', '片', '玉', '束', '袋', '丁', '尾', '匹', '株', '房', '缶', '合', '杯', '粒', '枝', '箱', '膳', '振り', '滴', '節', '把', 'さく', '切',
]
// 量の代わりに書く語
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

// 書き方の揺れだけをそろえる(cc と ml、大匙と大さじ)。片とかけのような別の語は別の単位のまま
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
  String.raw`^(.*?)\s*(?:([大中小])\s*)?(${AMOUNT}|半)\s*(${alternatives(SUFFIX_UNITS)})?\s*分?\s*(?:程度|ほど|くらい|ぐらい|位|強|弱)?$`,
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

// 「2〜3」は多い方。読めなければ null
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

// 頭の記号(・●☆ など)と、名前と量の間の区切り(…、:、‥)を外す
function stripMarks(text: string): string {
  return text
    .replace(/^[・●◎○◯☆★■□◆◇▪▫※*•\-–—]+\s*/, '')
    .replace(/\s*(?:…+|\.{2,}|・{2,}|‥+|:)\s*/g, ' ')
    .trim()
}

// 丸かっこの中身は書き添え(みじん切り・300g など)。名前と量を分けたあとで書き添えに回す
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
  // 「大さじ2」だけの行は、名前の無い量なので分けない
  if (suffix && suffix[1]!.trim() && !PREFIX_UNITS.includes(suffix[1]!.trim())) {
    // 単位の無い「半」は量として読まない(「半熟卵」の「半」と区別できないため)
    if (suffix[3] === '半' && !suffix[4]) return null
    const amount = parseAmountRange(suffix[3]!)
    if (amount !== null) {
      return { name: suffix[1]!, amount, unit: normalizeUnit(suffix[4] ?? null), size: suffix[2] }
    }
  }
  return null
}

const cleanName = (name: string) => name.replace(/[\s・:、,]+$/, '').trim()

// 材料の1行を名前・量・単位に分ける。分けられなければ名前だけにする。空の行は null
export function parseIngredientLine(raw: string): Ingredient | null {
  const text = normalizeText(raw)
  if (!text) return null
  const body = stripMarks(text)
  if (!body) return { name: text, amount: null, unit: null }
  const { rest, notes } = takeNotes(body)
  if (!rest) return { name: body, amount: null, unit: null }

  let split = splitAmount(rest)
  // 「豚肉(200g)」のように量がかっこの中にしか無いときは、かっこの方を量として読む
  if (!split) {
    const index = notes.findIndex((n) => splitAmount(`x ${n}`)?.amount != null)
    if (index >= 0) {
      const inner = splitAmount(`x ${notes[index]}`)!
      notes.splice(index, 1)
      split = { name: rest, amount: inner.amount, unit: inner.unit }
    }
  }
  const allNotes = split?.size ? [split.size, ...notes] : notes
  const ingredient: Ingredient = split
    ? { name: cleanName(split.name) || rest, amount: split.amount, unit: split.unit }
    : { name: cleanName(rest) || rest, amount: null, unit: null }
  return allNotes.length > 0 ? { ...ingredient, note: allNotes.join('・') } : ingredient
}

// 貼り付けた複数行を1行ずつ分ける
export function parseIngredientText(text: string): Ingredient[] {
  return text
    .split(/\r?\n/)
    .map(parseIngredientLine)
    .filter((i): i is Ingredient => i !== null)
}

// 量の入力欄の文字。空は null(量なし)、読めなければ ok: false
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

// 量の見せ方。1/4・1/3・1/2・2/3・3/4 は分数、それ以外は小数第2位まで
export function formatAmount(amount: number): string {
  const whole = Math.floor(amount + 1e-9)
  const rest = amount - whole
  if (rest < 1e-6) return String(whole)
  const fraction = FRACTIONS.find(([v]) => Math.abs(v - rest) < 1e-3)
  if (fraction) return whole > 0 ? `${whole}と${fraction[1]}` : fraction[1]
  return String(Number(amount.toFixed(2)))
}

// 単位を数字の前に書くもの(大さじ2)
const LEADING_UNITS = new Set(['大さじ', '小さじ'])

// 「200g」「大さじ2」「少々」。量も単位も無ければ空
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

// 買い物の量の丸め。g・ml・cm は整数、大さじ・カップは 1/2、ほかは 1/4 刻み。0 にはしない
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

// 料理は dishServings 人分のレシピ。予定の人数に合わせて量を計算し直す
// 買い物リストで合計する材料の見分け。量の無い材料(「塩 少々」「鶏むね肉」)は量のある材料と合計しない。
// drizzle/0010_shopping_marks.sql の移し替えも同じ形の key を SQL で作る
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

function toIngredient(value: unknown): Ingredient | null {
  if (typeof value === 'string') return parseIngredientLine(value)
  if (!isRecord(value) || typeof value.name !== 'string') return null
  const name = value.name.replace(/\s+/g, ' ').trim()
  if (!name) return null
  const amount =
    typeof value.amount === 'number' && Number.isFinite(value.amount) && value.amount > 0 ? value.amount : null
  const unit = typeof value.unit === 'string' ? normalizeUnit(value.unit) : null
  const note = typeof value.note === 'string' ? value.note.trim() : ''
  return note ? { name, amount, unit, note } : { name, amount, unit }
}

// 保存してある材料を読む。前の版の「1行の文字」の材料も同じ関数で分けて読む
export function readIngredients(json: string): Ingredient[] {
  try {
    const value: unknown = JSON.parse(json)
    if (!Array.isArray(value)) return []
    return value.map(toIngredient).filter((i): i is Ingredient => i !== null)
  } catch {
    return []
  }
}

const sameIngredient = (a: Ingredient, b: Ingredient) =>
  a.name === b.name && a.amount === b.amount && a.unit === b.unit && (a.note ?? '') === (b.note ?? '')

// 画面から来た材料の配列を確かめる。名前の無い行は捨て、まったく同じ行は1つにする
export function parseIngredientList(raw: unknown): Validation<Ingredient[]> {
  if (raw === undefined) return { ok: true, value: [] }
  if (!Array.isArray(raw)) return { ok: false, error: '材料が読めませんでした' }
  const list: Ingredient[] = []
  for (const value of raw) {
    const ingredient = toIngredient(value)
    if (!ingredient) continue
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

// 材料の入力欄の1行。量は打った文字のまま持ち、保存するときに読む。名前の欄のかっこは書き添えになる
export type IngredientRow = { name: string; amount: string; unit: string }

export function ingredientToRow(i: Ingredient): IngredientRow {
  return {
    name: i.note ? `${i.name}(${i.note})` : i.name,
    amount: i.amount === null ? '' : formatAmount(i.amount),
    unit: i.unit ?? '',
  }
}

// 名前の空の行は捨てる。量が読めない行があれば通さない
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
