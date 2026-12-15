import { type Ingredient, parseIngredientList } from './ingredients.ts'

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
// 何行もある・1行に区切りで並べた・文章になっている、のどれかのときだけ LLM に読ませる
// NFKC のあとで見るので、全角の「／」「，」も半角になっている。数字にはさまれた「/」は分数
const SEPARATED = /[、,。・;]|(?<!\d)\/|\/(?!\d)|各/
export const needsReading = (text: string) => {
  const t = text.normalize('NFKC').trim()
  return t.includes('\n') || SEPARATED.test(t)
}

// LLM が作り話をしていないか。名前はどれも貼った文の中にあり、量の数は文の中の数(分数・「4分の1」・「半」・「ひと」も)から読めること
const KANJI_DIGITS = '一二三四五六七八九十'
// 小数第2位までで比べる(1/3 と 0.33 を同じ数とみなす)
const cents = (n: number) => Math.round(n * 100)
function numbersIn(text: string): Set<number> {
  const t = text.normalize('NFKC')
  const values = new Set<number>()
  for (const m of t.matchAll(/\d+(?:\.\d+)?/g)) values.add(cents(Number(m[0])))
  for (const m of t.matchAll(/(\d+)\/(\d+)/g)) values.add(cents(Number(m[1]) / Number(m[2])))
  for (const m of t.matchAll(/(\d+)(?:\s*と\s*|\s+)(\d+)\/(\d+)/g)) values.add(cents(Number(m[1]) + Number(m[2]) / Number(m[3])))
  for (const m of t.matchAll(/(\d+)分の(\d+)/g)) values.add(cents(Number(m[2]) / Number(m[1])))
  if (t.includes('半')) values.add(cents(0.5))
  if (t.includes('ひと')) values.add(cents(1))
  for (const [i, digit] of [...KANJI_DIGITS].entries()) if (t.includes(digit)) values.add(cents(i + 1))
  return values
}

const compact = (text: string) => text.normalize('NFKC').replace(/\s/g, '')

export function isGroundedIn(text: string, ingredients: Ingredient[]): boolean {
  const body = compact(text)
  const numbers = numbersIn(text)
  return ingredients.every(
    (i) => body.includes(compact(i.name)) && (i.amount === null || numbers.has(cents(i.amount))),
  )
}

// 読めなかった理由。どれでも行は足さず、文は入力欄に残す
export type ReadFailure = 'failed' | 'unreadable' | 'ungrounded'
export type ReadResult = { ok: true; ingredients: Ingredient[] } | { ok: false; reason: ReadFailure }

// ask は LLM に文を渡して返事の本文を返す。投げたら(無料枠切れ・時間切れ)failed
export async function readIngredientText(text: string, ask: (text: string) => Promise<unknown>): Promise<ReadResult> {
  let raw: unknown
  try {
    raw = await ask(text)
  } catch {
    return { ok: false, reason: 'failed' }
  }
  const ingredients = readExtracted(raw)
  if (!ingredients) return { ok: false, reason: 'unreadable' }
  if (!isGroundedIn(text, ingredients)) return { ok: false, reason: 'ungrounded' }
  return { ok: true, ingredients }
}
