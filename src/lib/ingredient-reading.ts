import { type Ingredient, parseIngredientList, parseIngredientText } from './ingredients.ts'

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

// 1つの材料を1行で打っただけ(「豚バラ肉 200g」)ならルールのパーサーで足りる。
// 何行もある・1行に区切りで並べた・文章になっている、のどれかのときだけ LLM に読ませる
// NFKC のあとで見るので、全角の「／」「，」も半角になっている。数字にはさまれた「/」は分数
const SEPARATED = /[、,。・;]|(?<!\d)\/|\/(?!\d)|各/
export const needsReading = (text: string) => {
  const t = text.normalize('NFKC').trim()
  return t.includes('\n') || SEPARATED.test(t)
}

export type ReadResult = { ingredients: Ingredient[]; source: 'ai' | 'rules' }

// ask は LLM に文を渡して返事の本文を返す。失敗(無料枠切れ・時間切れ・読めない返事)はルールのパーサーに戻す
export async function readIngredientText(text: string, ask: (text: string) => Promise<unknown>): Promise<ReadResult> {
  let fromAi: Ingredient[] | null = null
  try {
    fromAi = readExtracted(await ask(text))
  } catch {}
  return fromAi ? { ingredients: fromAi, source: 'ai' } : { ingredients: parseIngredientText(text), source: 'rules' }
}
