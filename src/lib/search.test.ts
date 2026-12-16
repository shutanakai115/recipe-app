import { describe, expect, test } from 'vitest'
import { dishSearchText, filterDishes, foldKana, frequentTags, searchWords, tagCandidates } from './search'
import type { Tag } from './tags'

describe('かなのそろえ方', () => {
  test('カタカナはひらがなに、半角カナと全角英数も同じ字にそろえる', () => {
    expect(foldKana('ナスノアゲビタシ')).toBe('なすのあげびたし')
    expect(foldKana('ﾅｽ')).toBe('なす')
    expect(foldKana('ＡＢＣabc')).toBe('abcabc')
    expect(foldKana('ヴァ・ヶ')).toBe('ゔぁ・ゖ')
  })

  test('長音と漢字はそのまま', () => {
    expect(foldKana('カレーライス')).toBe('かれーらいす')
    expect(foldKana('麻婆豆腐')).toBe('麻婆豆腐')
  })
})

describe('言葉とタグで料理を絞る', () => {
  const dishes = [
    { id: 'nasu', searchText: dishSearchText(['ナスの揚げびたし', 'なす', 'めんつゆ', null, 'さいこう']), tagIds: ['side'] },
    { id: 'curry', searchText: dishSearchText(['カレーライス', '玉ねぎ', 'ニンジン', '翌日のほうがおいしい']), tagIds: ['main', 'again'] },
    { id: 'mapo', searchText: dishSearchText(['麻婆豆腐', '豆腐', '花椒']), tagIds: ['main'] },
  ]
  const ids = (list: { id: string }[]) => list.map((d) => d.id)

  test('ひらがなとカタカナを同じ字として、料理名・材料・メモ・コメントのどれかに当たる料理', () => {
    expect(ids(filterDishes(dishes, searchWords('なす'), []))).toEqual(['nasu'])
    expect(ids(filterDishes(dishes, searchWords('にんじん'), []))).toEqual(['curry'])
    expect(ids(filterDishes(dishes, searchWords('おいしい'), []))).toEqual(['curry'])
    expect(ids(filterDishes(dishes, searchWords('サイコウ'), []))).toEqual(['nasu'])
  })

  test('空白で分けた言葉はどれも当たる料理だけ、選んだタグはどれも付いている料理だけ', () => {
    expect(ids(filterDishes(dishes, searchWords('豆腐 花椒'), []))).toEqual(['mapo'])
    expect(ids(filterDishes(dishes, searchWords('豆腐 玉ねぎ'), []))).toEqual([])
    expect(ids(filterDishes(dishes, [], ['main']))).toEqual(['curry', 'mapo'])
    expect(ids(filterDishes(dishes, [], ['main', 'again']))).toEqual(['curry'])
    expect(ids(filterDishes(dishes, searchWords('  '), []))).toEqual(['nasu', 'curry', 'mapo'])
  })
})

describe('タグの候補', () => {
  const tags: (Tag & { uses: number })[] = [
    { id: 'fav', kind: 'reaction', name: 'お気に入り', key: 'best', uses: 3 },
    { id: 'again', kind: 'reaction', name: 'また食べたい', key: 'repeat', uses: 5 },
    { id: 'main', kind: 'course', name: '主菜', key: 'main', uses: 5 },
    { id: 'dessert', kind: 'course', name: 'デザート', key: 'dessert', uses: 0 },
    { id: 'sweet', kind: 'course', name: 'あまいデザート', key: null, uses: 1 },
  ]

  test('検索欄に打った文字を含むタグを、頭が合う物から出す。選んだタグは出さない', () => {
    expect(tagCandidates(tags, 'でざ', []).map((t) => t.id)).toEqual(['dessert', 'sweet'])
    expect(tagCandidates(tags, 'デザ', ['dessert']).map((t) => t.id)).toEqual(['sweet'])
    expect(tagCandidates(tags, ' ', [])).toEqual([])
  })

  test('よく使うタグは使った数の多い順(同じなら元の順)。選んだタグと使っていないタグは出さない', () => {
    expect(frequentTags(tags, []).map((t) => t.id)).toEqual(['again', 'main', 'fav', 'sweet'])
    expect(frequentTags(tags, ['again'], 2).map((t) => t.id)).toEqual(['main', 'fav'])
  })
})
