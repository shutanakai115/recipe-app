import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import type { Ingredient } from './ingredients'
import { scaleIngredients } from './recipe'

const item = (name: string, amount: number | null, unit: string | null): Ingredient => ({ name, amount, unit })

describe('振る舞い(B)', () => {
  test('B-001: 予定の人数がレシピと同じなら、材料の量はそのまま', () => {
    const list = [item('玉ねぎ', 1 / 3, '個'), item('豚肉', 150, 'g')]
    expect(scaleIngredients(list, 2, 2)).toEqual(list)
  })

  test('B-002: 2人分のレシピを4人分で予定したら、量を2倍にする', () => {
    expect(scaleIngredients([item('豚肉', 150, 'g'), item('卵', 1, '個')], 4, 2)).toEqual([
      item('豚肉', 300, 'g'),
      item('卵', 2, '個'),
    ])
  })

  test('B-003: 割り切れない量は、買い物リストと同じ刻みで丸める(g は整数、個は1/4)', () => {
    expect(scaleIngredients([item('豚肉', 100, 'g'), item('玉ねぎ', 1, '個')], 2, 3)).toEqual([
      item('豚肉', 67, 'g'),
      item('玉ねぎ', 0.75, '個'),
    ])
  })

  test('B-004: 量の無い材料(塩 少々など)は、何人分でも量の無いまま', () => {
    expect(scaleIngredients([item('塩', null, '少々')], 4, 2)).toEqual([item('塩', null, '少々')])
  })
})

const run = { seed: 20261216, numRuns: 300 }

describe('プロパティ(P)', () => {
  test('P-001: 人数を変えても、材料の名前と並びと単位は変わらない', () => {
    const ingredient = fc.record({
      name: fc.string({ minLength: 1 }),
      amount: fc.option(fc.double({ min: 0.1, max: 1000, noNaN: true }), { nil: null }),
      unit: fc.constantFrom('g', '個', '大さじ', null),
    })
    fc.assert(
      fc.property(fc.array(ingredient, { maxLength: 10 }), fc.integer({ min: 1, max: 20 }), fc.integer({ min: 1, max: 20 }), (list, plan, dish) => {
        const scaled = scaleIngredients(list, plan, dish)
        expect(scaled.map((i) => [i.name, i.unit, i.amount === null])).toEqual(list.map((i) => [i.name, i.unit, i.amount === null]))
      }),
      run,
    )
  })
})
