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
  parseIngredientText,
  readIngredients,
  roundAmount,
  rowsToIngredients,
  scaleAmount,
} from './ingredients'

const ing = (name: string, amount: number | null = null, unit: string | null = null, note?: string): Ingredient =>
  note ? { name, amount, unit, note } : { name, amount, unit }

describe('材料の1行を名前・量・単位に分ける', () => {
  const cases: [string, Ingredient][] = [
    // 末尾の数字+単位
    ['豚バラ肉 200g', ing('豚バラ肉', 200, 'g')],
    ['鶏むね肉300g', ing('鶏むね肉', 300, 'g')],
    ['卵 2個', ing('卵', 2, '個')],
    ['ナス 3本', ing('ナス', 3, '本')],
    ['米 2合', ing('米', 2, '合')],
    ['豆腐 1丁', ing('豆腐', 1, '丁')],
    ['牛乳 200ml程度', ing('牛乳', 200, 'ml')],
    ['水 200cc', ing('水', 200, 'ml')],
    ['卵 2', ing('卵', 2, null)],
    // 単位を数字の前に書くもの
    ['醤油 大さじ2', ing('醤油', 2, '大さじ')],
    ['醤油大さじ2', ing('醤油', 2, '大さじ')],
    ['だしの素 小さじ1/2', ing('だしの素', 0.5, '小さじ')],
    ['薄力粉 大2', ing('薄力粉', 2, '大さじ')],
    ['砂糖 小1', ing('砂糖', 1, '小さじ')],
    ['サラダ油 大さじ1杯', ing('サラダ油', 1, '大さじ')],
    ['水 カップ1', ing('水', 1, 'カップ')],
    // 全角数字・分数
    ['ピーマン２個', ing('ピーマン', 2, '個')],
    ['しょうゆ　大さじ１', ing('しょうゆ', 1, '大さじ')],
    ['キャベツ 1/4個', ing('キャベツ', 0.25, '個')],
    ['にんじん １／３本', ing('にんじん', 1 / 3, '本')],
    ['甜麺醤 大さじ1と1/2', ing('甜麺醤', 1.5, '大さじ')],
    ['水 1と1/2カップ', ing('水', 1.5, 'カップ')],
    ['レモン汁 1/2個分', ing('レモン汁', 0.5, '個')],
    ['キャベツ 半玉', ing('キャベツ', 0.5, '玉')],
    // 幅は多い方
    ['卵 2〜3個', ing('卵', 3, '個')],
    ['じゃがいも 2～3個', ing('じゃがいも', 3, '個')],
    // 量の代わりの語
    ['塩 少々', ing('塩', null, '少々')],
    ['塩こしょう少々', ing('塩こしょう', null, '少々')],
    ['サラダ油 適量', ing('サラダ油', null, '適量')],
    ['七味 お好みで', ing('七味', null, 'お好みで')],
    ['しょうが ひとかけ', ing('しょうが', 1, 'かけ')],
    ['にんにく 1片', ing('にんにく', 1, '片')],
    // 記号・区切り・かっこ
    ['☆みりん 大さじ1', ing('みりん', 1, '大さじ')],
    ['・豆腐…1丁', ing('豆腐', 1, '丁')],
    ['砂糖：小さじ1', ing('砂糖', 1, '小さじ')],
    ['玉ねぎ 1/2個（みじん切り）', ing('玉ねぎ', 0.5, '個', 'みじん切り')],
    ['鶏もも肉 1枚(300g)', ing('鶏もも肉', 1, '枚', '300g')],
    ['豚ひき肉(200g)', ing('豚ひき肉', 200, 'g')],
    ['玉ねぎ 小1個', ing('玉ねぎ', 1, '個', '小')],
    // 分けられないものは名前だけ
    ['鶏むね肉', ing('鶏むね肉')],
    ['【合わせ調味料】', ing('【合わせ調味料】')],
    ['半熟卵', ing('半熟卵')],
    ['大根 なるべく太いもの', ing('大根 なるべく太いもの')],
    ['200g', ing('200g')],
    ['大さじ2', ing('大さじ2')],
  ]

  test.each(cases)('%s', (line, expected) => {
    const result = parseIngredientLine(line)
    expect(result).not.toBeNull()
    expect(result!.name).toBe(expected.name)
    expect(result!.unit).toBe(expected.unit)
    if (expected.amount === null) expect(result!.amount).toBeNull()
    else expect(result!.amount).toBeCloseTo(expected.amount, 6)
    expect(result!.note).toBe(expected.note)
  })

  test('空の行は null', () => {
    expect(parseIngredientLine('   ')).toBeNull()
    expect(parseIngredientLine('')).toBeNull()
  })

  test('複数行を貼ると行ごとに分け、空の行は飛ばす', () => {
    expect(parseIngredientText('豚バラ肉 200g\n\nキャベツ 1/4個\r\n塩 少々')).toEqual([
      ing('豚バラ肉', 200, 'g'),
      ing('キャベツ', 0.25, '個'),
      ing('塩', null, '少々'),
    ])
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
