import { describe, expect, test } from 'vitest'
import { parseDishesSearch, parseDishInput, tagIdsOf } from './dishes'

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
