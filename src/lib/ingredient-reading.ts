import { type Ingredient, normalizeUnit, parseIngredientList } from './ingredients.ts'

// 材料の入力欄に打った・貼った文を、LLM の返事かルールのパーサーで材料の行にする決まり。LLM を呼ぶところは src/worker/ingredient-model.ts
export const INGREDIENT_TEXT_MAX = 4000

// LLM の返事(文字の JSON か、もう読んである値)から材料を読む。形が違えば null
// 返事がコードの囲み(```json)で包まれていることがあるので、囲みの印を外してから読む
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

// 1つの材料を1行で打っただけ(「豚バラ肉 200g」)ならルールのパーサーで足りる(LLM は呼ばない)。
// 何行もある・1行に区切りで並べた・量が2つ以上ある・「と」でつないだ、のどれかのときだけ LLM に読ませる
// NFKC のあとで見るので、全角の「／」「，」も半角になっている。数字にはさまれた「/」は分数
const SEPARATED = /[、,。・;]|(?<!\d)\/|\/(?!\d)|各/
// 量の数1つ分。数字が「.」「/」「〜」「と」と空白だけでつながっていれば1つと数える(「1と1/2」「3〜4」「1 1/2」)
const AMOUNT = /\d(?:[\d.\/~〜と\s]*\d)?/g
// 「卵と牛乳」の「と」。「1と1/2」の「と」と、頭の「と」(とり肉)は数えない
const JOINED = /[^\d\s]と[^\d]/
export const needsReading = (text: string) => {
  const t = text.normalize('NFKC').trim()
  return t.includes('\n') || SEPARATED.test(t) || JOINED.test(t) || [...t.matchAll(AMOUNT)].length > 1
}

// LLM が作り話をしていないかを、貼った文の区切り(行・「／」「、」「。」)ごとに見る。
// 返した1行の名前・量の数・単位が、どれか1つの区切りの中にそろっていること
const SEGMENT = /[、,;。]|(?<!\d)\/|\/(?!\d)/
// レシピサイトの材料欄は名前と量が別の行になる(「豚バラ肉」の次の行に「200g」)。数の無い行の次が量だけの行なら、2行を1つの区切りとみなす。
// 量だけの行は、数字か「大さじ」「小さじ」「大」「小」「カップ」と数字で始まる行と、「少々」「適量」だけの行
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
  return joined.flatMap((line) => line.split(SEGMENT).map((s) => s.trim()))
}

// 小数第2位までで比べる(1/3 と 0.33 を同じ数とみなす)
const cents = (n: number) => Math.round(n * 100)
const KANJI_DIGITS = '一二三四五六七八九'
const kanjiNumber = (k: string) => {
  const [tens, ones] = k.includes('十') ? k.split('十') : ['', k]
  const digit = (c: string | undefined) => KANJI_DIGITS.indexOf(c ?? '') + 1
  return k.includes('十') ? (tens ? digit(tens) : 1) * 10 + (ones ? digit(ones) : 0) : digit(ones)
}
// 「ひとつまみ」「ふたかけ」「みっつ」のような、かなの数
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

// 単位は書き方の揺れ(cc と ml、大 と 大さじ)を同じとみなす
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

// 読めなかった理由。どれでも行は足さず、文は入力欄に残す
export type ReadFailure = 'failed' | 'unreadable' | 'ungrounded'
// dropped は文と合わなかったので外した材料の名前。leftover はその材料が書いてあった区切りの文(入力欄に戻す)
export type ReadResult =
  | { ok: true; ingredients: Ingredient[]; dropped: string[]; leftover: string }
  | { ok: false; reason: ReadFailure }

// ask は LLM に文を渡して返事の本文を返す。投げたら(無料枠切れ・時間切れ)failed
export async function readIngredientText(text: string, ask: (text: string) => Promise<unknown>): Promise<ReadResult> {
  let raw: unknown
  try {
    raw = await ask(text)
  } catch {
    return { ok: false, reason: 'failed' }
  }
  const read = readExtracted(raw)
  if (!read) return { ok: false, reason: 'unreadable' }
  const segments = segmentsOf(text)
  const grounded = (i: Ingredient) => segments.some((segment) => isGroundedIn(segment, i))
  const ingredients = read.filter(grounded)
  const dropped = read.filter((i) => !grounded(i))
  if (read.length > 0 && ingredients.length === 0) return { ok: false, reason: 'ungrounded' }
  const leftover = [...new Set(dropped.flatMap((i) => segments.filter((s) => compact(s).includes(compact(i.name)))))]
  return { ok: true, ingredients, dropped: dropped.map((i) => i.name), leftover: leftover.join('／') }
}
