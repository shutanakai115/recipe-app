import { describe, expect, test } from 'vitest'
import {
  type DishSummary,
  likePattern,
  parseDishesSearch,
  parseIngredientLines,
  rankDishes,
} from './dishes'

function dish(name: string, count: number, avgRating: number | null, lastCookedOn: string | null): DishSummary {
  return { id: name, name, referenceUrl: null, count, avgRating, lastCookedOn, memberAverages: [] }
}

const dishes = [
  dish('照り焼き', 7, 3.6, '2026-12-12'),
  dish('麻婆豆腐', 3, 5, '2026-12-08'),
  dish('肉じゃが', 2, 4.5, '2026-09-20'),
  dish('生姜焼き', 4, 4.5, '2026-12-04'),
  dish('回鍋肉', 0, null, null),
]

const names = (list: DishSummary[]) => list.map((d) => d.name)

describe('rankDishes', () => {
  test('rating は平均★の高い順、同点は回数の多い順', () => {
    expect(names(rankDishes(dishes, { sort: 'rating' }))).toEqual([
      '麻婆豆腐',
      '生姜焼き',
      '肉じゃが',
      '照り焼き',
      '回鍋肉',
    ])
  })

  test('stale は最後に作った日の古い順', () => {
    expect(names(rankDishes(dishes, { sort: 'stale' }))).toEqual([
      '肉じゃが',
      '生姜焼き',
      '麻婆豆腐',
      '照り焼き',
      '回鍋肉',
    ])
  })

  test('sort が無ければ rating', () => {
    expect(names(rankDishes(dishes, {}))[0]).toBe('麻婆豆腐')
  })

  test('count は回数の多い順', () => {
    expect(names(rankDishes(dishes, { sort: 'count' }))[0]).toBe('照り焼き')
  })

  test('未記録はどの並びでも末尾', () => {
    for (const sort of ['rating', 'stale', 'count'] as const) {
      expect(names(rankDishes(dishes, { sort })).at(-1)).toBe('回鍋肉')
    }
  })

  test('min は平均★の下限で、未記録も外す', () => {
    expect(names(rankDishes(dishes, { sort: 'stale', min: 4.5 }))).toEqual([
      '肉じゃが',
      '生姜焼き',
      '麻婆豆腐',
    ])
  })
})

describe('parseDishesSearch', () => {
  test('知らない sort・範囲外の min・空の q は捨てる', () => {
    expect(parseDishesSearch({ sort: 'x', min: '9', q: '  ', cook: '' })).toEqual({})
  })

  test('有効な値は残す', () => {
    expect(parseDishesSearch({ sort: 'stale', min: '4', q: ' 豆腐 ', cook: 'm1' })).toEqual({
      sort: 'stale',
      min: 4,
      q: '豆腐',
      cook: 'm1',
    })
  })
})

test('parseIngredientLines は空行と重複を落とす', () => {
  expect(parseIngredientLines('豆腐\n\n 豚ひき肉 \n豆腐\n')).toEqual(['豆腐', '豚ひき肉'])
})

test('likePattern は % と _ を文字として探す', () => {
  expect(likePattern('100%_\\')).toBe('%100\\%\\_\\\\%')
})
