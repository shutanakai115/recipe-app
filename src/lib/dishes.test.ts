import { describe, expect, test } from 'vitest'
import { parseDishesSearch, parseDishInput, rankDishes, summarizeReactions, tagIdsOf } from './dishes'

const dish = (name: string, count: number, liked: number, lastCookedOn: string | null) => ({
  id: name,
  name,
  count,
  liked,
  lastCookedOn,
})

const dishes = [
  dish('照り焼き', 7, 1, '2026-12-12'),
  dish('麻婆豆腐', 3, 4, '2026-12-08'),
  dish('肉じゃが', 2, 2, '2026-09-20'),
  dish('生姜焼き', 4, 2, '2026-12-04'),
  dish('回鍋肉', 0, 0, null),
]

const names = (list: { name: string }[]) => list.map((d) => d.name)

describe('料理の並び', () => {
  test('liked は「また食べたい・お気に入り」の多い順、同じなら回数の多い順', () => {
    expect(names(rankDishes(dishes, 'liked'))).toEqual(['麻婆豆腐', '生姜焼き', '肉じゃが', '照り焼き', '回鍋肉'])
  })

  test('stale は最後に作った日の古い順', () => {
    expect(names(rankDishes(dishes, 'stale'))).toEqual(['肉じゃが', '生姜焼き', '麻婆豆腐', '照り焼き', '回鍋肉'])
  })

  test('並びを省くと liked、count は回数の多い順', () => {
    expect(names(rankDishes(dishes))[0]).toBe('麻婆豆腐')
    expect(names(rankDishes(dishes, 'count'))[0]).toBe('照り焼き')
  })

  test('未記録はどの並びでも末尾', () => {
    for (const sort of ['liked', 'stale', 'count'] as const) {
      expect(names(rankDishes(dishes, sort)).at(-1)).toBe('回鍋肉')
    }
  })
})

describe('反応の数', () => {
  test('タグごとに数え、好評(リピあり・最高)の数と、苦手が付いているかを出す', () => {
    const summary = summarizeReactions([
      { tagId: 'again', name: 'リピあり', key: 'repeat' as const },
      { tagId: 'fav', name: '最高', key: 'best' as const },
      { tagId: 'again', name: 'リピあり', key: 'repeat' as const },
      { tagId: 'fail', name: '失敗', key: 'failed' as const },
    ])
    expect(summary).toEqual({
      reactions: [
        { tagId: 'again', name: 'リピあり', count: 2 },
        { tagId: 'fav', name: '最高', count: 1 },
        { tagId: 'fail', name: '失敗', count: 1 },
      ],
      liked: 3,
      disliked: false,
    })
    expect(summarizeReactions([{ tagId: 'no', name: '苦手', key: 'dislike' as const }]).disliked).toBe(true)
  })
})

describe('parseDishesSearch', () => {
  test('知らない sort・空の q は捨てる', () => {
    expect(parseDishesSearch({ sort: 'x', q: '  ', cook: '', tags: '' })).toEqual({})
  })

  test('有効な値は残し、前の版の ?sort=rating は liked として読む', () => {
    expect(parseDishesSearch({ sort: 'rating', q: ' 豆腐 ', cook: 'm1', tags: 't1,t2' })).toEqual({
      sort: 'liked',
      q: '豆腐',
      tags: 't1,t2',
      cook: 'm1',
    })
    expect(tagIdsOf({ tags: 't1,,t2' })).toEqual(['t1', 't2'])
    expect(tagIdsOf({})).toEqual([])
  })
})

describe('料理の入力', () => {
  test('何人分は省くと2人分、材料は分けた形、品目のタグは重ねずに受け取る', () => {
    expect(
      parseDishInput({
        name: ' 回鍋肉 ',
        referenceUrl: '',
        ingredients: [{ name: 'キャベツ', amount: 0.25, unit: '個' }],
        memo: '  ',
        tagIds: ['main', 'main', 'side'],
      }),
    ).toEqual({
      ok: true,
      value: {
        name: '回鍋肉',
        referenceUrl: null,
        servings: 2,
        ingredients: [{ name: 'キャベツ', amount: 0.25, unit: '個' }],
        memo: null,
        tagIds: ['main', 'side'],
      },
    })
  })

  test('リンクだけでも通し、名前もリンクも無ければ通さない', () => {
    const linkOnly = parseDishInput({ referenceUrl: 'https://www.instagram.com/reel/abc/' })
    expect(linkOnly.ok && linkOnly.value.name).toBe('')
    expect(linkOnly.ok && linkOnly.value.tagIds).toEqual([])
    expect(parseDishInput({ name: ' ', referenceUrl: '' }).ok).toBe(false)
  })

  test('人数・リンク・タグが正しくなければ通さない', () => {
    expect(parseDishInput({ name: 'x', servings: 0 }).ok).toBe(false)
    expect(parseDishInput({ name: 'x', referenceUrl: 'javascript:alert(1)' }).ok).toBe(false)
    expect(parseDishInput({ name: 'x', tagIds: 'main' }).ok).toBe(false)
  })
})
