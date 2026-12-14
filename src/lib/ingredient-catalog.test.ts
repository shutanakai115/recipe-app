import { describe, expect, test } from 'vitest'
import { ingredientCatalog, suggestIngredients } from './ingredient-catalog'
import type { Ingredient } from './ingredients'

const ing = (name: string, amount: number | null, unit: string | null): Ingredient => ({ name, amount, unit })

const catalog = ingredientCatalog([
  [ing('豚ひき肉', 200, 'g'), ing('長ネギ', 1, '本'), ing('醤油', 1, '大さじ')],
  [ing('豚ひき肉', 300, 'g'), ing('醤油', 2, '大さじ'), ing('醤油', 1, '小さじ')],
  [ing('豚バラ肉', 200, 'g'), ing('ねぎ', null, '適量')],
  [ing('牛豚合いびき肉', 250, 'g')],
])

describe('前に使った材料', () => {
  test('名前と単位の組ごとに、使った料理の数の多い順', () => {
    expect(catalog.slice(0, 2)).toEqual(
      expect.arrayContaining([
        { name: '豚ひき肉', unit: 'g', dishes: 2 },
        { name: '醤油', unit: '大さじ', dishes: 2 },
      ]),
    )
    expect(catalog).toContainEqual({ name: '醤油', unit: '小さじ', dishes: 1 })
  })

  test('「豚」で名前の頭が合うものを先に、含むものをあとに出す', () => {
    expect(suggestIngredients(catalog, '豚').map((k) => `${k.name} ${k.unit}`)).toEqual([
      '豚ひき肉 g',
      '豚バラ肉 g',
      '牛豚合いびき肉 g',
    ])
  })

  test('カタカナとひらがなの違いは見ない', () => {
    expect(suggestIngredients(catalog, 'ネギ').map((k) => k.name)).toEqual(['ねぎ', '長ネギ'])
  })

  test('量を打ち始めたら出さない', () => {
    expect(suggestIngredients(catalog, '豚ひき肉 2')).toEqual([])
    expect(suggestIngredients(catalog, '豚200')).toEqual([])
    expect(suggestIngredients(catalog, '  ')).toEqual([])
  })

  test('もう表にある名前は出さない', () => {
    expect(suggestIngredients(catalog, '豚', ['豚ひき肉']).map((k) => k.name)).toEqual(['豚バラ肉', '牛豚合いびき肉'])
  })

  test('数は上限まで', () => {
    expect(suggestIngredients(catalog, '醤油', [], 1)).toHaveLength(1)
  })
})
