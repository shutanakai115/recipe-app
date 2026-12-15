import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import type { Ingredient } from './ingredients'
import { IMPRESSIONS_SHOWN, impressionLogs, scaleIngredients, visibleImpressions } from './recipe'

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

const log = (cookedOn: string, said: { reactions?: number; comments?: number; legacy?: string } = {}) => ({
  cookedOn,
  reactions: Array.from({ length: said.reactions ?? 0 }, (_, i) => ({ memberId: `m${i}`, tagId: 'fav' })),
  comments: Array.from({ length: said.comments ?? 0 }, (_, i) => ({ memberId: `m${i}`, comment: 'おいしい' })),
  comment: said.legacy ?? null,
})

describe('前回までの感想(B)', () => {
  test('B-005: 感想(反応かコメント)の付いた回だけを出し、感想の無い回は飛ばす', () => {
    const logs = [log('2026-12-10'), log('2026-12-03', { reactions: 1 }), log('2026-11-20', { comments: 1 }), log('2026-11-01', { legacy: '前の版のコメント' })]
    expect(impressionLogs(logs).map((l) => l.cookedOn)).toEqual(['2026-12-03', '2026-11-20', '2026-11-01'])
  })

  test('B-006: 新しい日から順に並べ、初めは2回分だけ出す', () => {
    const logs = impressionLogs([log('2026-11-01', { reactions: 1 }), log('2026-12-03', { reactions: 1 }), log('2026-11-20', { reactions: 1 })])
    expect(IMPRESSIONS_SHOWN).toBe(2)
    expect(visibleImpressions(logs, false).map((l) => l.cookedOn)).toEqual(['2026-12-03', '2026-11-20'])
  })

  test('B-007: 「もっと見る」で残りも新しい順に全部出し、「表示を少なくする」で2回分に戻る', () => {
    const logs = impressionLogs([log('2026-11-01', { reactions: 1 }), log('2026-12-03', { reactions: 1 }), log('2026-11-20', { reactions: 1 })])
    expect(visibleImpressions(logs, true).map((l) => l.cookedOn)).toEqual(['2026-12-03', '2026-11-20', '2026-11-01'])
    expect(visibleImpressions(logs, false)).toHaveLength(2)
  })
})

const run = { seed: 20261216, numRuns: 300 }

describe('プロパティ(P)', () => {
  test('P-002: 閉じているときに出す回は、開いたときの並びの頭と同じ', () => {
    const anyLog = fc.record({
      cookedOn: fc.integer({ min: 1, max: 28 }).map((d) => `2026-12-${String(d).padStart(2, '0')}`),
      reactions: fc.array(fc.constant({}), { maxLength: 2 }),
      comments: fc.array(fc.constant({}), { maxLength: 2 }),
      comment: fc.option(fc.constant('x'), { nil: null }),
    })
    fc.assert(
      fc.property(fc.array(anyLog, { maxLength: 8 }), (logs) => {
        const all = impressionLogs(logs)
        const shown = visibleImpressions(all, false)
        expect(shown).toEqual(visibleImpressions(all, true).slice(0, shown.length))
        expect(shown.length).toBe(Math.min(2, all.length))
      }),
      run,
    )
  })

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
