import { describe, expect, test } from 'vitest'
import {
  type Ingredient,
  amountLabel,
  formatAmount,
  ingredientLabel,
  ingredientToRow,
  parseAmountText,
  parseIngredientLine,
  parseIngredientList,
  readIngredients,
  roundAmount,
  rowsToIngredients,
  scaleAmount,
} from './ingredients'

const ing = (name: string, amount: number | null = null, unit: string | null = null, note?: string): Ingredient =>
  note ? { name, amount, unit, note } : { name, amount, unit }

describe('材料の1行を名前・量・単位に分ける', () => {
  const cases: [string, Ingredient][] = [
    ['薄力粉 大2', ing('薄力粉', 2, '大さじ')],
    ['砂糖 小1', ing('砂糖', 1, '小さじ')],
  ]

  test.each(cases)('%s', (line, expected) => {
    expect(parseIngredientLine(line)).toEqual(expected)
  })

  test('空の行は null', () => {
    expect(parseIngredientLine('   ')).toBeNull()
    expect(parseIngredientLine('')).toBeNull()
  })
})

describe('量の入力欄', () => {
  test('分数・帯分数・全角を読み、空は量なし', () => {
    expect(parseAmountText('1/2')).toEqual({ ok: true, value: 0.5 })
    expect(parseAmountText('1と1/2')).toEqual({ ok: true, value: 1.5 })
    expect(parseAmountText('２')).toEqual({ ok: true, value: 2 })
    expect(parseAmountText(' ')).toEqual({ ok: true, value: null })
  })

  test('読めない量は通さない', () => {
    expect(parseAmountText('たくさん').ok).toBe(false)
    expect(parseAmountText('0').ok).toBe(false)
    expect(parseAmountText('1/0').ok).toBe(false)
  })
})

describe('量の見せ方', () => {
  test('よく使う分数は分数で、それ以外は小数', () => {
    expect(formatAmount(0.5)).toBe('1/2')
    expect(formatAmount(1.5)).toBe('1と1/2')
    expect(formatAmount(1 / 3)).toBe('1/3')
    expect(formatAmount(2)).toBe('2')
    expect(formatAmount(1.2)).toBe('1.2')
  })

  test('大さじ・小さじは単位を前に、ほかは後ろに置く', () => {
    expect(amountLabel(2, '大さじ')).toBe('大さじ2')
    expect(amountLabel(200, 'g')).toBe('200g')
    expect(amountLabel(null, '少々')).toBe('少々')
    expect(amountLabel(2, null)).toBe('2')
    expect(amountLabel(null, null)).toBe('')
    expect(ingredientLabel(ing('玉ねぎ', 0.5, '個', 'みじん切り'))).toBe('玉ねぎ 1/2個(みじん切り)')
  })
})

describe('人数の倍率と丸め', () => {
  test('予定の人数 / 料理の人数 の倍にする', () => {
    expect(scaleAmount(200, 3, 2)).toBe(300)
    expect(scaleAmount(1, 1, 4)).toBe(0.25)
    expect(scaleAmount(null, 3, 2)).toBeNull()
  })

  test('g・ml は整数、大さじ・カップは 1/2、ほかは 1/4 刻みにし、0 にはしない', () => {
    expect(roundAmount(133.33, 'g')).toBe(133)
    expect(roundAmount(0.2, 'g')).toBe(1)
    expect(roundAmount(250.6, 'ml')).toBe(251)
    expect(roundAmount(1.3333, '大さじ')).toBe(1.5)
    expect(roundAmount(0.1, '大さじ')).toBe(0.5)
    expect(roundAmount(0.75, 'カップ')).toBe(1)
    expect(roundAmount(0.3333, '個')).toBe(0.25)
    expect(roundAmount(1.4, '本')).toBe(1.5)
    expect(roundAmount(1.25, 'kg')).toBe(1.3)
  })
})

describe('保存してある材料を読む', () => {
  test('前の版の文字の材料は同じ関数で分け、分けられない行は名前だけで残す', () => {
    const legacy = JSON.stringify(['豚バラ肉 200g', '【合わせ調味料】', '塩こしょう 少々', '鶏むね肉'])
    expect(readIngredients(legacy)).toEqual([
      ing('豚バラ肉', 200, 'g'),
      ing('【合わせ調味料】'),
      ing('塩こしょう', null, '少々'),
      ing('鶏むね肉'),
    ])
  })

  test('分けた形はそのまま読み、壊れた値は捨てる', () => {
    const json = JSON.stringify([
      { name: '卵', amount: 2, unit: '個' },
      { name: '', amount: 1, unit: null },
      { amount: 1 },
      { name: '塩', amount: -1, unit: '少々' },
    ])
    expect(readIngredients(json)).toEqual([ing('卵', 2, '個'), ing('塩', null, '少々')])
    expect(readIngredients('not json')).toEqual([])
  })
})

describe('材料の入力欄', () => {
  test('分けた材料を欄に出し、そのまま戻すと同じ材料になる', () => {
    const list = [ing('玉ねぎ', 0.5, '個', 'みじん切り'), ing('塩', null, '少々'), ing('甜麺醤', 1.5, '大さじ')]
    const rows = list.map(ingredientToRow)
    expect(rows[0]).toEqual({ name: '玉ねぎ(みじん切り)', amount: '1/2', unit: '個' })
    expect(rows[2]).toEqual({ name: '甜麺醤', amount: '1と1/2', unit: '大さじ' })
    expect(rowsToIngredients(rows)).toEqual({ ok: true, value: list })
  })

  test('名前の空の行は捨て、読めない量は通さない', () => {
    expect(rowsToIngredients([{ name: ' ', amount: '2', unit: '個' }])).toEqual({ ok: true, value: [] })
    expect(rowsToIngredients([{ name: '卵', amount: 'たくさん', unit: '' }]).ok).toBe(false)
  })
})

describe('画面から来た材料', () => {
  test('名前の無い行は捨て、まったく同じ行は1つにする', () => {
    const result = parseIngredientList([
      { name: ' 卵 ', amount: 2, unit: '個' },
      { name: '卵', amount: 2, unit: '個' },
      { name: '  ', amount: 1, unit: null },
      { name: '水', amount: 200, unit: 'cc' },
    ])
    expect(result).toEqual({ ok: true, value: [ing('卵', 2, '個'), ing('水', 200, 'ml')] })
  })

  test('長すぎる名前と配列でない値は通さない', () => {
    expect(parseIngredientList([{ name: 'あ'.repeat(51), amount: null, unit: null }]).ok).toBe(false)
    expect(parseIngredientList('卵').ok).toBe(false)
  })
})
