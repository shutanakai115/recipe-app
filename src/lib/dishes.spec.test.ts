import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { DEFAULT_SORT, NO_NAME, SORT_KEYS, dishLabel, lacksRecipe, parseDishInput, parseDishesSearch, rankDishes, summarizeReactions } from './dishes'
import { DEFAULT_TAGS, type TagKey } from './tags'

const rating = (name: string) => {
  const tag = DEFAULT_TAGS.rating.find((t) => t.name === name)!
  return { tagId: tag.key, name: tag.name, key: tag.key as TagKey | null }
}
const memo = (name: string, key: TagKey | null = null) => ({ tagId: `memo:${name}`, name, key })
const scoreOf = (...names: string[]) => summarizeReactions(names.map(rating)).score

const dish = (name: string, count: number, score: number, lastCookedOn: string | null = '2026-12-01') => ({
  name,
  count,
  score,
  lastCookedOn,
})
const names = (list: { name: string }[]) => list.map((d) => d.name)

describe('振る舞い(B)', () => {
  test('B-001: 料理の点数は、その料理の記録に付いた評価(1人1回で1件)の点数の平均', () => {
    expect(scoreOf('最高', '微妙')).toBe(0.5)
    expect(scoreOf('最高', 'soso')).toBe(1)
    expect(scoreOf('リピあり', 'soso')).toBe(0.5)
    expect(scoreOf('最高', '最高', '最高', '苦手')).toBe(1)
  })

  test('B-002: 評価が1件も無い料理の点数は 0。メモは点数に入らない', () => {
    expect(summarizeReactions([]).score).toBe(0)
    expect(summarizeReactions([memo('失敗', 'failed'), memo('ちょっと辛い')]).score).toBe(0)
    expect(summarizeReactions([rating('最高'), memo('失敗', 'failed'), memo('ちょっと辛い')]).score).toBe(2)
  })

  test('B-003: 苦手が1件でも付いた料理は「苦手あり」', () => {
    expect(summarizeReactions([rating('最高'), rating('苦手')]).disliked).toBe(true)
    expect(summarizeReactions([rating('微妙'), memo('失敗', 'failed')]).disliked).toBe(false)
  })

  test('B-004: 料理に付いた評価とメモは、タグごとに付いた数を数える', () => {
    expect(summarizeReactions([rating('リピあり'), memo('失敗', 'failed'), rating('リピあり')]).reactions).toEqual([
      { tagId: 'repeat', name: 'リピあり', count: 2 },
      { tagId: 'memo:失敗', name: '失敗', count: 1 },
    ])
  })

  test('B-005: 料理の並び替えの既定は「作った回数」の多い順', () => {
    expect(DEFAULT_SORT).toBe('count')
    expect(names(rankDishes([dish('肉じゃが', 2, 2), dish('カレー', 5, -1)]))).toEqual(['カレー', '肉じゃが'])
  })

  test('B-006: 「好評」順は点数の高い順。同点は作った回数の多い順、次に名前の順', () => {
    const dishes = [dish('肉じゃが', 9, -1), dish('焼きそば', 3, 0), dish('カレー', 1, 2)]
    expect(names(rankDishes(dishes, 'liked'))).toEqual(['カレー', '焼きそば', '肉じゃが'])
    const tied = [dish('ぶり大根', 2, 1), dish('あじフライ', 2, 1), dish('筑前煮', 4, 1)]
    expect(names(rankDishes(tied, 'liked'))).toEqual(['筑前煮', 'あじフライ', 'ぶり大根'])
  })

  test('B-007: 作った回数順で同じ回数なら点数の高い順、次に名前の順', () => {
    const dishes = [dish('ぶり大根', 3, 0), dish('あじフライ', 3, 0), dish('筑前煮', 3, 1.5)]
    expect(names(rankDishes(dishes, 'count'))).toEqual(['筑前煮', 'あじフライ', 'ぶり大根'])
  })

  test('B-008: ご無沙汰順は最後に作った日の古い順。同じ日なら点数の高い順、次に名前の順', () => {
    const dishes = [
      dish('ぶり大根', 1, 0, '2026-11-01'),
      dish('あじフライ', 1, 0, '2026-11-01'),
      dish('筑前煮', 1, 2, '2026-11-01'),
      dish('カレー', 1, 2, '2026-12-01'),
      dish('肉じゃが', 1, -2, '2026-10-01'),
    ]
    expect(names(rankDishes(dishes, 'stale'))).toEqual(['肉じゃが', '筑前煮', 'あじフライ', 'ぶり大根', 'カレー'])
  })

  test('B-009: まだ作っていない料理は、どの並びでも最後に名前の順で並ぶ', () => {
    const dishes = [dish('ぶり大根', 0, 0, null), dish('カレー', 1, -2), dish('あじフライ', 0, 0, null)]
    for (const sort of SORT_KEYS) {
      expect(names(rankDishes(dishes, sort))).toEqual(['カレー', 'あじフライ', 'ぶり大根'])
    }
  })

  test('B-010: 料理一覧の並び・さがす言葉・タグ・作った人は URL に残り、読めない値は捨てる', () => {
    expect(parseDishesSearch({ sort: 'stale', q: ' 豆腐 ', tags: 't1,t2', cook: 'm1' })).toEqual({
      sort: 'stale',
      q: '豆腐',
      tags: 't1,t2',
      cook: 'm1',
    })
    expect(parseDishesSearch({})).toEqual({})
    expect(parseDishesSearch({ sort: 1, q: 1, tags: 1, cook: 1 })).toEqual({})
  })

  test('B-011: 名前の無い料理は「名前なし」と出す', () => {
    expect(dishLabel('')).toBe(NO_NAME)
    expect(NO_NAME).toBe('名前なし')
    expect(dishLabel('カレー')).toBe('カレー')
  })

  test('B-012: 料理名は前後の空白を除き、続く空白は1つにして、100文字まで', () => {
    expect(parseDishInput({ name: ' ゆで  卵 ' })).toMatchObject({ ok: true, value: { name: 'ゆで 卵' } })
    expect(parseDishInput({ name: 'あ'.repeat(100) })).toMatchObject({ ok: true })
    expect(parseDishInput({ name: 'あ'.repeat(101) })).toEqual({ ok: false, error: '料理名は100文字までです' })
  })

  test('B-013: 料理のメモは前後の空白を除いて残す', () => {
    expect(parseDishInput({ name: 'カレー', memo: ' 翌日のほうがおいしい ' })).toMatchObject({
      ok: true,
      value: { memo: '翌日のほうがおいしい' },
    })
  })

  test('B-014: 材料が読めない料理は保存しない', () => {
    expect(parseDishInput({ name: 'カレー', ingredients: 'じゃがいも' })).toEqual({ ok: false, error: '材料が読めませんでした' })
  })

  test('B-015: 参考リンク・材料・作り方が3つとも空の料理は「レシピがまだ」。どれか1つでも入れると消える', () => {
    const empty = { referenceUrl: null, ingredients: [], memo: null }
    expect(lacksRecipe(empty)).toBe(true)
    expect(lacksRecipe({ ...empty, referenceUrl: 'https://example.com/yakisoba' })).toBe(false)
    expect(lacksRecipe({ ...empty, ingredients: [{ name: '中華麺', amount: 2, unit: '玉' }] })).toBe(false)
    expect(lacksRecipe({ ...empty, memo: '麺をほぐして炒める' })).toBe(false)
  })

  test('B-016: 「レシピがまだ」の絞り込みも URL に残る', () => {
    expect(parseDishesSearch({ recipe: 'none' })).toEqual({ recipe: 'none' })
    expect(parseDishesSearch({ recipe: 'all' })).toEqual({})
  })
})

const run = { seed: 20261219, numRuns: 300 }
const ratingName = fc.constantFrom(...DEFAULT_TAGS.rating.map((t) => t.name))

describe('性質(P)', () => {
  test('P-001: 点数は付いた評価の並び順に左右されず、いつも -2 から +2 の間', () => {
    fc.assert(
      fc.property(
        fc.array(ratingName, { maxLength: 20 }).chain((list) => fc.tuple(fc.constant(list), fc.shuffledSubarray(list, { minLength: list.length }))),
        ([list, shuffled]) => {
          const score = scoreOf(...list)
          expect(scoreOf(...shuffled)).toBe(score)
          expect(score).toBeGreaterThanOrEqual(-2)
          expect(score).toBeLessThanOrEqual(2)
        },
      ),
      run,
    )
  })

  test('P-002: 「好評」順では、作った料理のうち前にある料理の点数は後ろの料理の点数より低くならない', () => {
    const anyDish = fc.record({
      name: fc.string(),
      count: fc.nat({ max: 5 }),
      score: fc.integer({ min: -4, max: 4 }).map((n) => n / 2),
      lastCookedOn: fc.constant('2026-12-01'),
    })
    fc.assert(
      fc.property(fc.array(anyDish, { maxLength: 12 }), (dishes) => {
        const cooked = rankDishes(dishes, 'liked').filter((d) => d.count > 0)
        for (const [i, b] of cooked.entries()) {
          const a = cooked[i - 1]
          if (a) expect(a.score).toBeGreaterThanOrEqual(b.score)
        }
      }),
      run,
    )
  })
})
