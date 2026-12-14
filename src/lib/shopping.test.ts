import { describe, expect, test } from 'vitest'
import {
  type Mark,
  type ShoppingRow,
  applyMarks,
  arrangeShopping,
  dropSent,
  parseAddItems,
  parseMarks,
  parseQueue,
  queueMark,
  resolveMark,
} from './shopping'

describe('印の衝突は updated_at の新しい方が勝つ', () => {
  const row = { checkedAt: null, updatedAt: 1000 }

  test('行より新しい印は当たる', () => {
    expect(resolveMark(row, { itemId: 'a', checked: true, at: 2000 })).toEqual({
      checkedAt: 2000,
      updatedAt: 2000,
    })
  })

  test('印を外すと checked_at は空になる', () => {
    expect(resolveMark({ checkedAt: 1000, updatedAt: 1000 }, { itemId: 'a', checked: false, at: 1500 })).toEqual({
      checkedAt: null,
      updatedAt: 1500,
    })
  })

  test('行の方が新しいか同じ時刻なら、何も変えない', () => {
    expect(resolveMark(row, { itemId: 'a', checked: true, at: 999 })).toBeNull()
    expect(resolveMark(row, { itemId: 'a', checked: true, at: 1000 })).toBeNull()
  })

  test('オフラインで付けた古い印は、もう一人があとで外した印に負ける', () => {
    // A が地下で 10:00 に印、B が 10:05 に外して送った。A が 10:10 につながって 10:00 の印を送る
    const afterB = { checkedAt: null, updatedAt: 10_05 }
    expect(resolveMark(afterB, { itemId: 'a', checked: true, at: 10_00 })).toBeNull()
  })
})

describe('端末に貯める印', () => {
  test('同じ品目への印は新しい1つだけ残す', () => {
    let queue: Mark[] = []
    queue = queueMark(queue, { itemId: 'a', checked: true, at: 1 })
    queue = queueMark(queue, { itemId: 'b', checked: true, at: 2 })
    queue = queueMark(queue, { itemId: 'a', checked: false, at: 3 })
    expect(queue).toEqual([
      { itemId: 'b', checked: true, at: 2 },
      { itemId: 'a', checked: false, at: 3 },
    ])
  })

  test('古い印で新しい印を上書きしない', () => {
    const queue = queueMark([{ itemId: 'a', checked: false, at: 5 }], { itemId: 'a', checked: true, at: 4 })
    expect(queue).toEqual([{ itemId: 'a', checked: false, at: 5 }])
  })

  test('送り終えた印だけ外し、送っている間に付け直した印は残す', () => {
    const sent = [{ itemId: 'a', checked: true, at: 1 }]
    const queue = [
      { itemId: 'a', checked: false, at: 2 },
      { itemId: 'b', checked: true, at: 1 },
    ]
    expect(dropSent(queue, sent)).toEqual(queue)
    expect(dropSent([...sent, { itemId: 'b', checked: true, at: 1 }], sent)).toEqual([
      { itemId: 'b', checked: true, at: 1 },
    ])
  })

  test('貯めている印を画面の行に重ね、まだ送っていないことを pending で返す', () => {
    const items = [
      { id: 'a', checkedAt: null, updatedAt: 10 },
      { id: 'b', checkedAt: null, updatedAt: 10 },
    ]
    const shown = applyMarks(items, [
      { itemId: 'a', checked: true, at: 20 },
      { itemId: 'b', checked: true, at: 5 },
    ])
    expect(shown).toEqual([
      { id: 'a', checkedAt: 20, updatedAt: 20, pending: true },
      { id: 'b', checkedAt: null, updatedAt: 10, pending: false },
    ])
  })

  test('壊れた値は捨てて読む', () => {
    expect(parseQueue('not json')).toEqual([])
    expect(parseQueue('{"a":1}')).toEqual([])
    expect(parseQueue('[{"itemId":"a","checked":true,"at":1},{"itemId":"b"}]')).toEqual([
      { itemId: 'a', checked: true, at: 1 },
    ])
    expect(parseQueue(null)).toEqual([])
  })
})

describe('サーバーが受け取る印', () => {
  const now = 1_000_000_000

  test('5分以上先の時刻は受け取った時刻にそろえる', () => {
    const result = parseMarks({ marks: [{ itemId: 'a', checked: true, at: now + 3_600_000 }] }, now)
    expect(result).toEqual({ ok: true, value: [{ itemId: 'a', checked: true, at: now }] })
  })

  test('形の違う印が1つでもあれば通さない', () => {
    expect(parseMarks({ marks: [{ itemId: 'a', checked: 'yes', at: 1 }] }, now).ok).toBe(false)
    expect(parseMarks({}, now).ok).toBe(false)
  })
})

describe('買い物リストの並び', () => {
  const row = (patch: Partial<ShoppingRow> & { id: string }): ShoppingRow => ({
    text: patch.id,
    amount: null,
    unit: null,
    checkedAt: null,
    createdAt: 1,
    sources: [],
    ...patch,
  })
  const from = (planId: string, dishName: string, plannedOn: string) => ({
    planId,
    dishId: `d-${planId}`,
    dishName,
    plannedOn,
  })
  const hoikoro = from('p2', '回鍋肉', '2026-12-18')
  const mapo = from('p1', '麻婆豆腐', '2026-12-16')

  test('合計した物が先頭、料理ごとに予定の日の順、その他は最後、印を付けた物は買った物へ沈む', () => {
    const { groups, bought } = arrangeShopping([
      row({ id: '牛乳', createdAt: 1 }),
      row({ id: 'キャベツ', sources: [hoikoro], createdAt: 2 }),
      row({ id: '豆腐', sources: [mapo], createdAt: 3 }),
      row({ id: 'ピーマン', sources: [hoikoro], createdAt: 4 }),
      row({ id: '豚肉', sources: [mapo, hoikoro], createdAt: 5 }),
      row({ id: '豚バラ肉', sources: [hoikoro], checkedAt: 9 }),
      row({ id: '卵', checkedAt: 5 }),
    ])
    expect(groups.map((g) => [g.key, g.dishName, g.items.map((i) => i.id)])).toEqual([
      ['multi', null, ['豚肉']],
      ['p1', '麻婆豆腐', ['豆腐']],
      ['p2', '回鍋肉', ['キャベツ', 'ピーマン']],
      ['', null, ['牛乳']],
    ])
    expect(bought.map((i) => i.id)).toEqual(['卵', '豚バラ肉'])
  })
})

test('手で足す物は空なら通さず、同じ文字は1つにする', () => {
  expect(parseAddItems({ texts: ['  '] }).ok).toBe(false)
  expect(parseAddItems({ texts: ['牛乳', ' 牛乳 '] })).toEqual({ ok: true, value: { texts: ['牛乳'] } })
})
