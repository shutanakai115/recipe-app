import { describe, expect, test } from 'vitest'
import type { Ingredient } from './ingredients'
import { type DraftPlan, draftLines, lineKey, parseDraftInput, plansToList } from './shopping-draft'

const ing = (name: string, amount: number | null = null, unit: string | null = null): Ingredient => ({
  name,
  amount,
  unit,
})

const plan = (patch: Partial<DraftPlan> & { id: string }): DraftPlan => ({
  dishName: patch.id,
  plannedOn: '2026-12-16',
  cookLogId: null,
  listedAt: null,
  servings: 2,
  dishServings: 2,
  ingredients: [],
  ...patch,
})

describe('まだ足していない予定', () => {
  const plans = [
    plan({ id: 'before', plannedOn: '2026-12-14' }),
    plan({ id: 'first', plannedOn: '2026-12-15' }),
    plan({ id: 'cooked', cookLogId: 'l1' }),
    plan({ id: 'listed', listedAt: 1 }),
    plan({ id: 'open' }),
    plan({ id: 'last', plannedOn: '2026-12-21' }),
    plan({ id: 'after', plannedOn: '2026-12-22' }),
  ]

  test('範囲の両端を含み、作った予定ともう足した予定は除く', () => {
    expect(plansToList(plans, '2026-12-15', '2026-12-21').map((p) => p.id)).toEqual(['first', 'open', 'last'])
  })

  test('足したあとに作り直すと、新しく置いた予定だけが残る', () => {
    const afterAdding = plans.map((p) => (p.id === 'first' || p.id === 'open' ? { ...p, listedAt: 2 } : p))
    const withNew = [...afterAdding, plan({ id: 'new', plannedOn: '2026-12-17' })]
    expect(plansToList(withNew, '2026-12-15', '2026-12-21').map((p) => p.id)).toEqual(['last', 'new'])
  })
})

describe('買う物の行', () => {
  test('予定の人数 / 料理の人数 の倍にし、名前と単位が同じ材料は合計する', () => {
    const lines = draftLines([
      plan({
        id: 'curry',
        dishName: 'カレー',
        servings: 3,
        dishServings: 2,
        ingredients: [ing('玉ねぎ', 1, '個'), ing('豚こま肉', 200, 'g')],
      }),
      plan({
        id: 'nikujaga',
        dishName: '肉じゃが',
        plannedOn: '2026-12-18',
        servings: 2,
        dishServings: 4,
        ingredients: [ing('玉ねぎ', 1, '個'), ing('豚こま肉', 150, 'g')],
      }),
    ])
    expect(lines.map((l) => [l.name, l.amount, l.unit, l.sources.map((s) => s.dishName)])).toEqual([
      ['玉ねぎ', 2, '個', ['カレー', '肉じゃが']],
      ['豚こま肉', 375, 'g', ['カレー', '肉じゃが']],
    ])
  })

  test('単位が違えば合計しない', () => {
    const lines = draftLines([
      plan({ id: 'a', ingredients: [ing('醤油', 2, '大さじ')] }),
      plan({ id: 'b', ingredients: [ing('醤油', 1, '小さじ'), ing('醤油', 100, 'ml')] }),
    ])
    expect(lines.map((l) => [l.amount, l.unit])).toEqual([
      [2, '大さじ'],
      [1, '小さじ'],
      [100, 'ml'],
    ])
  })

  test('量の無い材料は合計せず、量のある同じ名前とも混ぜない。同じ書き方は1行にして料理を並べる', () => {
    const lines = draftLines([
      plan({ id: 'a', dishName: 'A', ingredients: [ing('塩', null, '少々'), ing('卵', 2, null)] }),
      plan({ id: 'b', dishName: 'B', ingredients: [ing('塩', null, '少々'), ing('卵')] }),
    ])
    expect(lines.map((l) => [l.name, l.amount, l.unit, l.sources.map((s) => s.dishName)])).toEqual([
      ['塩', null, '少々', ['A', 'B']],
      ['卵', 2, null, ['A']],
      ['卵', null, null, ['B']],
    ])
  })

  test('合計してから丸める', () => {
    // 1/3 個 × 3回 = 1個。料理ごとに 1/4 刻みへ丸めてから足すと 3/4 になってしまう
    const third = (id: string) =>
      plan({ id, servings: 1, dishServings: 3, ingredients: [ing('玉ねぎ', 1, '個')] })
    expect(draftLines([third('a'), third('b'), third('c')])[0]?.amount).toBe(1)
    const sauce = plan({ servings: 1, dishServings: 3, id: 's', ingredients: [ing('醤油', 2, '大さじ')] })
    expect(draftLines([sauce])[0]?.amount).toBe(0.5)
  })

  test('1つの予定の中で同じ材料が2行あっても、料理は1つだけ並べる', () => {
    const lines = draftLines([plan({ id: 'a', ingredients: [ing('卵', 1, '個'), ing('卵', 2, '個')] })])
    expect(lines).toEqual([
      { key: lineKey('卵', '個', true), name: '卵', amount: 3, unit: '個', sources: [{ planId: 'a', dishName: 'a', plannedOn: '2026-12-16' }] },
    ])
  })
})

test('足す入力は予定が1つ以上', () => {
  expect(parseDraftInput({ planIds: ['p1', 'p1'], skip: ['k'] })).toEqual({
    ok: true,
    value: { planIds: ['p1'], skip: ['k'] },
  })
  expect(parseDraftInput({ planIds: [] }).ok).toBe(false)
  expect(parseDraftInput({ planIds: 'p1' }).ok).toBe(false)
})
