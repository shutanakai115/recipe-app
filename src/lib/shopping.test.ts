import { describe, expect, test } from 'vitest'
import type { Ingredient } from './ingredients'
import {
  type ManualItem,
  type Mark,
  type MarkRow,
  type OpenPlan,
  arrangeShopping,
  boughtShares,
  dropSent,
  inRange,
  itemMarkId,
  lineKey,
  parseAddItems,
  parseMarkId,
  parseMarks,
  parseQueue,
  planPortions,
  portionMarkId,
  queueMark,
  resolveMark,
  shoppingRows,
  toggledState,
} from './shopping'

const ing = (name: string, amount: number | null = null, unit: string | null = null): Ingredient => ({
  name,
  amount,
  unit,
})

const plan = (patch: Partial<OpenPlan> & { id: string }): OpenPlan => ({
  dishId: `d-${patch.id}`,
  dishName: patch.id,
  plannedOn: '2026-12-16',
  servings: 2,
  dishServings: 2,
  ingredients: [],
  ...patch,
})

const today = '2026-12-15'

const curry = plan({
  id: 'curry',
  dishName: 'カレー',
  servings: 3,
  ingredients: [ing('玉ねぎ', 1, '個'), ing('豚こま肉', 200, 'g'), ing('塩', null, '少々')],
})
const nikujaga = plan({
  id: 'nikujaga',
  dishName: '肉じゃが',
  plannedOn: '2026-12-17',
  servings: 2,
  dishServings: 4,
  ingredients: [ing('玉ねぎ', 2, '個'), ing('じゃがいも', 4, '個'), ing('塩', null, '少々')],
})

function list(plans: OpenPlan[], marks: [string, MarkRow][] = [], items: ManualItem[] = [], queue: Mark[] = []) {
  const portions = planPortions(plans, new Map(marks))
  return shoppingRows({ today, items, portions }, queue, 'all')
}

const view = (rows: ReturnType<typeof list>) =>
  rows.map((r) => [r.state, r.name, r.amount, r.sources.map((s) => s.planId).join('+')])

describe('予定から計算する買い物リスト', () => {
  test('予定の人数 / 料理の人数 倍にし、名前と単位が同じ材料は合計する', () => {
    expect(view(list([curry, nikujaga]))).toEqual([
      ['need', '玉ねぎ', 2.5, 'curry+nikujaga'],
      ['need', '豚こま肉', 300, 'curry'],
      ['need', '塩', null, 'curry+nikujaga'],
      ['need', 'じゃがいも', 2, 'nikujaga'],
    ])
  })

  test('同じ料理に同じ材料が2行あれば、1つの内訳にまとめる', () => {
    const portions = planPortions([plan({ id: 'p', ingredients: [ing('醤油', 1, '大さじ'), ing('醤油', 2, '大さじ')] })], new Map())
    expect(portions.map((p) => [p.name, p.amount])).toEqual([['醤油', 3]])
  })

  test('予定を足すと増え、やめると(予定が無くなると)減る', () => {
    expect(list([curry]).find((r) => r.name === '玉ねぎ')?.amount).toBe(1.5)
    expect(list([curry, nikujaga]).find((r) => r.name === '玉ねぎ')?.amount).toBe(2.5)
  })

  test('一部を買ったあとに予定を足すと、足した分だけがまだ買っていない行として出る', () => {
    const bought: [string, MarkRow][] = [[portionMarkId('curry', lineKey('玉ねぎ', '個', true)), { state: 'bought', updatedAt: 5 }]]
    expect(view(list([curry, nikujaga], bought)).filter((r) => r[1] === '玉ねぎ')).toEqual([
      ['bought', '玉ねぎ', 1.5, 'curry'],
      ['need', '玉ねぎ', 1, 'nikujaga'],
    ])
  })

  test('内訳が全部買ってあれば、合計した行は買った物になる', () => {
    const key = lineKey('玉ねぎ', '個', true)
    const rows = list([curry, nikujaga], [
      [portionMarkId('curry', key), { state: 'bought', updatedAt: 5 }],
      [portionMarkId('nikujaga', key), { state: 'bought', updatedAt: 6 }],
    ])
    expect(view(rows).filter((r) => r[1] === '玉ねぎ')).toEqual([['bought', '玉ねぎ', 2.5, 'curry+nikujaga']])
  })

  test('家にある物は、次に予定を足しても戻らない(足した分だけが出る)', () => {
    const home: [string, MarkRow][] = [[portionMarkId('curry', lineKey('塩', '少々', false)), { state: 'home', updatedAt: 5 }]]
    expect(view(list([curry], home)).filter((r) => r[1] === '塩')).toEqual([['home', '塩', null, 'curry']])
    expect(view(list([curry, nikujaga], home)).filter((r) => r[1] === '塩')).toEqual([
      ['home', '塩', null, 'curry'],
      ['need', '塩', null, 'nikujaga'],
    ])
  })

  test('「買った物を消す」で外した分は出さない', () => {
    const cleared: [string, MarkRow][] = [[portionMarkId('curry', lineKey('豚こま肉', 'g', true)), { state: 'cleared', updatedAt: 5 }]]
    expect(list([curry], cleared).some((r) => r.name === '豚こま肉')).toBe(false)
  })

  test('行を押すと、内訳の全部に同じ印を付ける', () => {
    const row = list([curry, nikujaga]).find((r) => r.name === '玉ねぎ')!
    expect(row.markIds).toEqual([
      portionMarkId('curry', lineKey('玉ねぎ', '個', true)),
      portionMarkId('nikujaga', lineKey('玉ねぎ', '個', true)),
    ])
    expect(toggledState(row)).toBe('bought')
    expect(toggledState({ state: 'bought' })).toBeNull()
    expect(toggledState({ state: 'home' })).toBeNull()
  })

  test('端末に貯めた印も行に重ねる(まだ送っていない印は pending)', () => {
    const key = lineKey('じゃがいも', '個', true)
    const rows = list([nikujaga], [], [], [{ id: portionMarkId('nikujaga', key), state: 'bought', at: 9 }])
    expect(rows.find((r) => r.name === 'じゃがいも')).toMatchObject({ state: 'bought', pending: true })
  })

  test('手で足した物も同じ印で動く', () => {
    const milk: ManualItem = { id: 'm', text: '牛乳', amount: null, unit: null, state: null, createdAt: 1, updatedAt: 1 }
    const rows = list([], [], [milk], [{ id: itemMarkId('m'), state: 'home', at: 2 }])
    expect(rows).toMatchObject([{ id: 'i|m', name: '牛乳', state: 'home', pending: true, sources: [] }])
  })
})

test('予定をやめたときは、その予定の分で買ってあった物だけを(丸めて)残す', () => {
  const key = (name: string, unit: string) => portionMarkId('curry', lineKey(name, unit, true))
  const portions = planPortions(
    [curry],
    new Map<string, MarkRow>([
      [key('玉ねぎ', '個'), { state: 'bought', updatedAt: 1 }],
      [key('豚こま肉', 'g'), { state: 'home', updatedAt: 1 }],
    ]),
  )
  expect(boughtShares(portions)).toEqual([{ text: '玉ねぎ', amount: 1.5, unit: '個' }])
})

describe('期間', () => {
  test('今週は今日の週の土曜まで、全部は今日以降すべて', () => {
    // 2026-12-15 は火曜。その週の土曜は 12-19
    expect(inRange('2026-12-19', 'week', today)).toBe(true)
    expect(inRange('2026-12-20', 'week', today)).toBe(false)
    expect(inRange('2026-12-20', 'all', today)).toBe(true)
  })
})

describe('印の衝突は updated_at の新しい方が勝つ', () => {
  const row: MarkRow = { state: null, updatedAt: 1000 }

  test('行より新しい印は当たる', () => {
    expect(resolveMark(row, { id: 'i:a', state: 'bought', at: 2000 })).toEqual({ state: 'bought', updatedAt: 2000 })
  })

  test('行の方が新しいか同じ時刻なら、何も変えない', () => {
    expect(resolveMark(row, { id: 'i:a', state: 'bought', at: 999 })).toBeNull()
    expect(resolveMark(row, { id: 'i:a', state: 'bought', at: 1000 })).toBeNull()
  })

  test('オフラインで付けた古い印は、もう一人があとで外した印に負ける', () => {
    const afterB: MarkRow = { state: null, updatedAt: 10_05 }
    expect(resolveMark(afterB, { id: 'i:a', state: 'bought', at: 10_00 })).toBeNull()
  })
})

describe('端末に貯める印', () => {
  test('同じ所への印は新しい1つだけ残し、古い印で上書きしない', () => {
    let queue: Mark[] = []
    queue = queueMark(queue, { id: 'i:a', state: 'bought', at: 1 })
    queue = queueMark(queue, { id: 'i:b', state: 'bought', at: 2 })
    queue = queueMark(queue, { id: 'i:a', state: null, at: 3 })
    queue = queueMark(queue, { id: 'i:a', state: 'home', at: 2 })
    expect(queue).toEqual([
      { id: 'i:b', state: 'bought', at: 2 },
      { id: 'i:a', state: null, at: 3 },
    ])
  })

  test('送り終えた印だけ外し、送っている間に付け直した印は残す', () => {
    const sent: Mark[] = [{ id: 'i:a', state: 'bought', at: 1 }]
    const queue: Mark[] = [
      { id: 'i:a', state: null, at: 2 },
      { id: 'i:b', state: 'bought', at: 1 },
    ]
    expect(dropSent(queue, sent)).toEqual(queue)
  })

  test('壊れた値と前の版の形の印は捨てて読む', () => {
    expect(parseQueue('not json')).toEqual([])
    expect(parseQueue('[{"itemId":"a","checked":true,"at":1},{"id":"i:b","state":"home","at":2}]')).toEqual([
      { id: 'i:b', state: 'home', at: 2 },
    ])
    expect(parseQueue(null)).toEqual([])
  })

  test('印の id は手で足した物と予定の材料を見分ける。材料の key に : が入っていてもよい', () => {
    expect(parseMarkId('i:abc')).toEqual({ kind: 'item', itemId: 'abc' })
    expect(parseMarkId(portionMarkId('p1', 'a:b\u0001g\u0001n'))).toEqual({ kind: 'plan', planId: 'p1', key: 'a:b\u0001g\u0001n' })
    expect(parseMarkId('p:')).toBeNull()
    expect(parseMarkId('x:1')).toBeNull()
  })
})

describe('サーバーが受け取る印', () => {
  const now = 1_000_000_000

  test('5分以上先の時刻は受け取った時刻にそろえ、同じ所への印は新しい方だけ残す', () => {
    const result = parseMarks(
      {
        marks: [
          { id: 'i:a', state: 'bought', at: now + 3_600_000 },
          { id: 'i:b', state: 'bought', at: 5 },
          { id: 'i:b', state: null, at: 6 },
        ],
      },
      now,
    )
    expect(result).toEqual({
      ok: true,
      value: [
        { id: 'i:a', state: 'bought', at: now },
        { id: 'i:b', state: null, at: 6 },
      ],
    })
  })

  test('形の違う印が1つでもあれば通さない。買った物を消した印(cleared)は端末からは送れない', () => {
    expect(parseMarks({ marks: [{ id: 'i:a', state: 'yes', at: 1 }] }, now).ok).toBe(false)
    expect(parseMarks({ marks: [{ id: 'i:a', state: 'cleared', at: 1 }] }, now).ok).toBe(false)
    expect(parseMarks({ marks: [{ itemId: 'a', checked: true, at: 1 }] }, now).ok).toBe(false)
    expect(parseMarks({}, now).ok).toBe(false)
  })
})

describe('買い物リストの並び', () => {
  const milk: ManualItem = { id: 'milk', text: '牛乳', amount: null, unit: null, state: null, createdAt: 1, updatedAt: 1 }
  const egg: ManualItem = { id: 'egg', text: '卵', amount: null, unit: null, state: 'bought', createdAt: 2, updatedAt: 3 }

  test('合計した物が先頭、料理ごとに予定の日の順、その他は最後。買った物と家にある物は印を付けた順', () => {
    const potato = portionMarkId('nikujaga', lineKey('じゃがいも', '個', true))
    const pork = portionMarkId('curry', lineKey('豚こま肉', 'g', true))
    const rows = list([curry, nikujaga], [[potato, { state: 'home', updatedAt: 4 }], [pork, { state: 'bought', updatedAt: 9 }]], [milk, egg])
    const { groups, bought, home } = arrangeShopping(rows)
    expect(groups.map((g) => [g.key, g.dishName, g.items.map((i) => i.name)])).toEqual([
      ['multi', null, ['玉ねぎ', '塩']],
      ['', null, ['牛乳']],
    ])
    expect(bought.map((i) => i.name)).toEqual(['卵', '豚こま肉'])
    expect(home.map((i) => i.name)).toEqual(['じゃがいも'])
  })

  test('1つの予定だけの材料は、その料理のまとまりに入る', () => {
    const { groups } = arrangeShopping(list([nikujaga, plan({ id: 'mapo', dishName: '麻婆豆腐', ingredients: [ing('豆腐', 1, '丁')] })]))
    expect(groups.map((g) => [g.key, g.dishName, g.plannedOn])).toEqual([
      ['mapo', '麻婆豆腐', '2026-12-16'],
      ['nikujaga', '肉じゃが', '2026-12-17'],
    ])
  })
})

test('手で足す物は空なら通さず、同じ文字は1つにする', () => {
  expect(parseAddItems({ texts: ['  '] }).ok).toBe(false)
  expect(parseAddItems({ texts: ['牛乳', ' 牛乳 '] })).toEqual({ ok: true, value: { texts: ['牛乳'] } })
})
