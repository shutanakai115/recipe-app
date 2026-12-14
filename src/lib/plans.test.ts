import { describe, expect, test } from 'vitest'
import {
  type LinkablePlan,
  parsePlanInput,
  parsePlanPatch,
  pickAnother,
  pickCandidates,
  planDays,
  planToLink,
  todayView,
} from './plans'

const plan = (patch: Partial<LinkablePlan> & { id: string }): LinkablePlan => ({
  dishId: 'mapo',
  plannedOn: '2026-12-14',
  cookLogId: null,
  createdAt: 1,
  ...patch,
})

describe('記録に結ぶ予定', () => {
  const log = { dishId: 'mapo', cookedOn: '2026-12-14' }

  test('予定から開いた記録は、日付を変えていてもその予定に結ぶ', () => {
    const plans = [plan({ id: 'a' }), plan({ id: 'b', plannedOn: '2026-12-12' })]
    expect(planToLink(plans, log, 'b')).toBe('b')
  })

  test('予定を経ずに記録しても、同じ日・同じ料理のまだ作っていない予定に結ぶ', () => {
    expect(planToLink([plan({ id: 'a' })], log)).toBe('a')
  })

  test('同じ日に同じ料理の予定が2つあれば、先に入れた方に結ぶ', () => {
    const plans = [plan({ id: 'late', createdAt: 5 }), plan({ id: 'early', createdAt: 2 })]
    expect(planToLink(plans, log)).toBe('early')
  })

  test('日が違う予定・別の料理の予定・もう作った予定には結ばない', () => {
    const plans = [
      plan({ id: 'other-day', plannedOn: '2026-12-15' }),
      plan({ id: 'other-dish', dishId: 'curry' }),
      plan({ id: 'done', cookLogId: 'log-1' }),
    ]
    expect(planToLink(plans, log)).toBeNull()
  })

  test('予定から開いて料理名を変えたら、その予定ではなく同じ日・同じ料理の予定を探す', () => {
    const plans = [plan({ id: 'curry', dishId: 'curry' }), plan({ id: 'mapo' })]
    expect(planToLink(plans, log, 'curry')).toBe('mapo')
  })

  test('もう作った予定から開き直しても、二重には結ばない', () => {
    expect(planToLink([plan({ id: 'done', cookLogId: 'log-1' })], log, 'done')).toBeNull()
  })
})

describe('今日なに作る？の候補', () => {
  const today = '2026-12-14'
  const dish = (id: string, avgRating: number | null, lastCookedOn: string | null) => ({
    id,
    avgRating,
    lastCookedOn,
  })

  test('★4以上で、14日以上作っていない料理だけ', () => {
    const dishes = [
      dish('ok', 4.5, '2026-11-30'), // ちょうど14日前
      dish('recent', 5, '2026-12-01'), // 13日前
      dish('low', 3.9, '2026-09-01'),
      dish('edge', 4, '2026-10-01'), // ちょうど★4
      dish('never', null, null),
    ]
    expect(pickCandidates(dishes, today).map((d) => d.id)).toEqual(['ok', 'edge'])
  })

  test('もう一回は、候補が2つ以上なら今の料理を避ける', () => {
    const list = [{ id: 'a' }, { id: 'b' }]
    expect(pickAnother(list, 'a', () => 0)?.id).toBe('b')
    expect(pickAnother(list, 'a', () => 0.999)?.id).toBe('b')
  })

  test('候補が1つなら同じ料理、0件なら null', () => {
    expect(pickAnother([{ id: 'a' }], 'a', () => 0.5)?.id).toBe('a')
    expect(pickAnother([], null, () => 0.5)).toBeNull()
  })
})

describe('今日の画面の出し分け', () => {
  test('まだ作っていない今日の予定があれば予定', () => {
    const view = todayView([{ id: 'p', cookLogId: null }], [])
    expect(view).toEqual({ kind: 'planned', plans: [{ id: 'p', cookLogId: null }] })
  })

  test('今日もう記録していれば記録。残りの予定も一緒に出す', () => {
    const view = todayView(
      [
        { id: 'done', cookLogId: 'l1' },
        { id: 'left', cookLogId: null },
      ],
      ['l1'],
    )
    expect(view).toEqual({ kind: 'cooked', logs: ['l1'], leftover: [{ id: 'left', cookLogId: null }] })
  })

  test('予定も記録も無ければ「今日なに作る？」', () => {
    expect(todayView([], []).kind).toBe('free')
  })
})

test('献立は今日から2週間、月をまたいで並ぶ', () => {
  const days = planDays('2026-12-25')
  expect(days).toHaveLength(14)
  expect(days[0]).toBe('2026-12-25')
  expect(days[13]).toBe('2027-01-07')
})

describe('予定の入力', () => {
  test('メモは1行にして、空なら null', () => {
    const result = parsePlanInput({ plannedOn: '2026-12-18', name: ' 回鍋肉 ', note: '金曜は\n早く帰る' })
    expect(result).toEqual({
      ok: true,
      value: {
        plannedOn: '2026-12-18',
        name: '回鍋肉',
        referenceUrl: null,
        ingredients: [],
        note: '金曜は 早く帰る',
        shopping: [],
      },
    })
  })

  test('買い物リストに足す物は空白を除いて重ねない', () => {
    const result = parsePlanInput({
      plannedOn: '2026-12-18',
      name: '回鍋肉',
      shopping: ['キャベツ', ' キャベツ ', '', 'ピーマン'],
    })
    expect(result.ok && result.value.shopping).toEqual(['キャベツ', 'ピーマン'])
  })

  test('日付と料理名が無ければ通さない', () => {
    expect(parsePlanInput({ plannedOn: '2026-02-30', name: 'x' }).ok).toBe(false)
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: ' ' }).ok).toBe(false)
  })

  test('動かすときは日付だけ、メモだけでもよい', () => {
    expect(parsePlanPatch({ plannedOn: '2026-12-20' })).toEqual({ ok: true, value: { plannedOn: '2026-12-20' } })
    expect(parsePlanPatch({ note: '' })).toEqual({ ok: true, value: { note: null } })
    expect(parsePlanPatch({ plannedOn: 'tomorrow' }).ok).toBe(false)
  })
})
