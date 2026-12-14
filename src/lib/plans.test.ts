import { describe, expect, test } from 'vitest'
import { parsePlanInput, parsePlanPatch, suggestDishes } from './plans'

describe('献立に追加するシートのおすすめ', () => {
  const date = '2026-12-20'
  const dish = (id: string, avgRating: number | null, lastCookedOn: string | null) => ({
    id,
    name: id,
    avgRating,
    lastCookedOn,
  })

  test('★4以上で、その日までに14日以上作っていない料理だけ', () => {
    const dishes = [
      dish('ok', 4.5, '2026-12-06'), // その日のちょうど14日前
      dish('recent', 5, '2026-12-07'), // 13日前
      dish('low', 3.9, '2026-09-01'),
      dish('edge', 4, '2026-10-01'), // ちょうど★4
      dish('never', null, null),
    ]
    expect(suggestDishes(dishes, [], date).map((d) => d.id)).toEqual(['ok', 'edge'])
  })

  test('その日の前後7日に予定のある料理は出さない', () => {
    const dishes = [dish('before', 5, '2026-10-01'), dish('after', 5, '2026-10-01'), dish('far', 5, '2026-10-01')]
    const plans = [
      { dishId: 'before', plannedOn: '2026-12-13' }, // 7日前
      { dishId: 'after', plannedOn: '2026-12-27' }, // 7日後
      { dishId: 'far', plannedOn: '2026-12-28' }, // 8日後
    ]
    expect(suggestDishes(dishes, plans, date).map((d) => d.id)).toEqual(['far'])
  })

  test('★の高い順、同じなら長く作っていない順', () => {
    const dishes = [dish('b', 4.5, '2026-11-01'), dish('a', 5, '2026-11-20'), dish('c', 4.5, '2026-10-01')]
    expect(suggestDishes(dishes, [], date).map((d) => d.id)).toEqual(['a', 'c', 'b'])
  })
})

describe('予定の入力', () => {
  test('人数を省くと null(サーバーで家の人数にする)', () => {
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: ' 回鍋肉 ' })).toEqual({
      ok: true,
      value: { plannedOn: '2026-12-18', dish: { name: '回鍋肉' }, servings: null },
    })
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: '回鍋肉', servings: 3 })).toEqual({
      ok: true,
      value: { plannedOn: '2026-12-18', dish: { name: '回鍋肉' }, servings: 3 },
    })
  })

  test('今ある料理は id で指せる(名前なしの料理も置ける)', () => {
    expect(parsePlanInput({ plannedOn: '2026-12-18', dishId: 'd1' })).toEqual({
      ok: true,
      value: { plannedOn: '2026-12-18', dish: { id: 'd1' }, servings: null },
    })
  })

  test('日付・料理名・人数が正しくなければ通さない', () => {
    expect(parsePlanInput({ plannedOn: '2026-02-30', name: 'x' }).ok).toBe(false)
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: ' ' }).ok).toBe(false)
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: 'x', servings: 0 }).ok).toBe(false)
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: 'x', servings: 1.5 }).ok).toBe(false)
  })

  test('動かすときは日付だけ、人数だけでもよい', () => {
    expect(parsePlanPatch({ plannedOn: '2026-12-20' })).toEqual({ ok: true, value: { plannedOn: '2026-12-20' } })
    expect(parsePlanPatch({ servings: 3 })).toEqual({ ok: true, value: { servings: 3 } })
    expect(parsePlanPatch({ plannedOn: 'tomorrow' }).ok).toBe(false)
    expect(parsePlanPatch({ servings: 21 }).ok).toBe(false)
  })
})
