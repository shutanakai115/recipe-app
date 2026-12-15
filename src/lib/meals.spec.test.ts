import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { addDays } from './dates'
import {
  type PlanFate,
  canFinishMeal,
  canStartMeal,
  coversPlans,
  finishProgress,
  mealStatus,
  mealsToAsk,
  mealsToFinish,
} from './meals'
import { ASK_DAYS } from './plans'

const TODAY = '2026-12-15'
const YESTERDAY = '2026-12-14'
const TOMORROW = '2026-12-16'
const DINNER = 'tag-dinner'
const LUNCH = 'tag-lunch'
const ME = 'm-shuta'
const PARTNER = 'm-partner'

const plan = (id: string, plannedOn: string, mealTagId: string | null, outcome: string | null = null) => ({
  id,
  plannedOn,
  mealTagId,
  outcome,
})

describe('振る舞い(B)', () => {
  test('B-001: 明日以降の食事には、作ったかどうかを聞かない(いただきますを出さない・押せない)', () => {
    expect(mealStatus(TOMORROW, false, TODAY)).toBe('later')
    expect(canStartMeal(TOMORROW, false, TODAY)).toMatchObject({ ok: false, status: 409 })
  })

  test('B-002: 今日の食事は、まだ誰も押していなければ、いただきますを押せる', () => {
    expect(mealStatus(TODAY, false, TODAY)).toBe('open')
    expect(canStartMeal(TODAY, false, TODAY)).toEqual({ ok: true })
  })

  test('B-003: いただきますは1つの食事に1回。押したあとは、その食事はごちそうさまを待つ', () => {
    expect(mealStatus(TODAY, true, TODAY)).toBe('eating')
    expect(canStartMeal(TODAY, true, TODAY)).toMatchObject({ ok: false, status: 409 })
  })

  test('B-004: 前の日の、いただきますを押さなかった食事は、あとからいただきますを押せる', () => {
    expect(mealStatus(YESTERDAY, false, TODAY)).toBe('open')
    expect(canStartMeal(YESTERDAY, false, TODAY)).toEqual({ ok: true })
  })

  test('B-005: ごちそうさまは、いただきますのあとに、外していないメンバーが自分の分を送る', () => {
    expect(canFinishMeal(true, true)).toEqual({ ok: true })
    expect(canFinishMeal(false, true)).toMatchObject({ ok: false, status: 409 })
    expect(canFinishMeal(true, false)).toMatchObject({ ok: false, status: 403 })
  })

  test('B-006: 食事の枠には、ごちそうさまを送った人と、あと何人かが出る', () => {
    expect(finishProgress([ME, PARTNER], [])).toEqual({ done: [], remaining: 2 })
    expect(finishProgress([ME, PARTNER], [ME])).toEqual({ done: [ME], remaining: 1 })
    expect(finishProgress([ME, PARTNER], [PARTNER, ME])).toEqual({ done: [ME, PARTNER], remaining: 0 })
  })

  test('B-007: 外したメンバーが前に送ったごちそうさまは、送った人にも残りの人数にも数えない', () => {
    expect(finishProgress([ME], ['m-archived'])).toEqual({ done: [], remaining: 1 })
  })

  test('B-008: いただきますを押さなかった食事は、次の日に食事ごとにまとめて聞く', () => {
    const plans = [plan('p1', YESTERDAY, DINNER), plan('p2', YESTERDAY, DINNER), plan('p3', YESTERDAY, LUNCH)]
    const asked = mealsToAsk(plans, [], TODAY)
    expect(asked).toHaveLength(2)
    expect(asked.find((m) => m.mealTagId === DINNER)?.plans.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(asked.find((m) => m.mealTagId === LUNCH)?.plans.map((p) => p.id)).toEqual(['p3'])
  })

  test('B-009: 今日と明日以降の食事、いただきますを押した食事、状態の付いた予定は聞かない', () => {
    const plans = [
      plan('today', TODAY, DINNER),
      plan('tomorrow', TOMORROW, DINNER),
      plan('started', YESTERDAY, DINNER),
      plan('skipped', YESTERDAY, LUNCH, 'skipped'),
    ]
    expect(mealsToAsk(plans, [{ date: YESTERDAY, mealTagId: DINNER }], TODAY)).toEqual([])
  })

  test('B-010: 聞くのは7日前まで。新しい日から順に聞く', () => {
    expect(ASK_DAYS).toBe(7)
    const old = addDays(TODAY, -ASK_DAYS)
    const tooOld = addDays(TODAY, -ASK_DAYS - 1)
    const asked = mealsToAsk([plan('a', old, DINNER), plan('b', YESTERDAY, DINNER), plan('c', tooOld, DINNER)], [], TODAY)
    expect(asked.map((m) => m.date)).toEqual([YESTERDAY, old])
  })

  test('B-011: 時間の無い予定は、時間なしの食事として1つにまとめる', () => {
    const asked = mealsToAsk([plan('p1', YESTERDAY, null), plan('p2', YESTERDAY, null)], [], TODAY)
    expect(asked).toEqual([{ date: YESTERDAY, mealTagId: null, plans: [expect.objectContaining({ id: 'p1' }), expect.objectContaining({ id: 'p2' })] }])
  })

  test('B-012: ごちそうさまを送っていない人には、次の日に自分の分だけ出す。相手が送ったかどうかは見ない', () => {
    const meals = [
      { date: YESTERDAY, mealTagId: DINNER, finishedBy: [PARTNER] },
      { date: YESTERDAY, mealTagId: LUNCH, finishedBy: [ME] },
    ]
    expect(mealsToFinish(meals, ME, TODAY).map((m) => m.mealTagId)).toEqual([DINNER])
    expect(mealsToFinish(meals, PARTNER, TODAY).map((m) => m.mealTagId)).toEqual([LUNCH])
  })

  test('B-013: ごちそうさまの聞き残しは、新しい日から順に出す', () => {
    const older = addDays(TODAY, -2)
    const meals = [
      { date: older, mealTagId: DINNER, finishedBy: [] },
      { date: YESTERDAY, mealTagId: DINNER, finishedBy: [] },
    ]
    expect(mealsToFinish(meals, ME, TODAY).map((m) => m.date)).toEqual([YESTERDAY, older])
  })

  test('B-014: 今日の食事のごちそうさまは、上の枠には出さない(食事の枠のボタンから送る)', () => {
    expect(mealsToFinish([{ date: TODAY, mealTagId: DINNER, finishedBy: [] }], ME, TODAY)).toEqual([])
  })

  test('B-015: いただきますでは、食事の予定を1つ残らず「作った」「ずらす」「やめる」のどれかに分ける', () => {
    const cooked: PlanFate = { planId: 'p1', fate: 'cooked' }
    const moved: PlanFate = { planId: 'p2', fate: 'move', to: TOMORROW }
    expect(coversPlans(['p1', 'p2'], [cooked, moved])).toBe(true)
    expect(coversPlans(['p1', 'p2'], [cooked, { planId: 'p2', fate: 'stop' }])).toBe(true)
    expect(coversPlans(['p1', 'p2'], [cooked])).toBe(false)
    expect(coversPlans(['p1'], [cooked, cooked])).toBe(false)
    expect(coversPlans(['p1'], [{ planId: 'other', fate: 'cooked' }])).toBe(false)
    expect(coversPlans(['p1', 'p2'], [cooked, { planId: 'other', fate: 'stop' }])).toBe(false)
  })
})

const run = { seed: 20261215, numRuns: 300 }
const day = fc.integer({ min: -ASK_DAYS - 3, max: 3 }).map((n) => addDays(TODAY, n))
const mealTag = fc.constantFrom(DINNER, LUNCH, null)
const anyPlan = fc.record({
  id: fc.uuid(),
  plannedOn: day,
  mealTagId: mealTag,
  outcome: fc.constantFrom(null, null, 'cooked', 'skipped'),
})

describe('プロパティ(P)', () => {
  test('P-001: 聞く食事どうしは重ならず、中の予定はどれもその食事の、状態の付いていない過去の予定', () => {
    fc.assert(
      fc.property(fc.array(anyPlan, { maxLength: 30 }), (plans) => {
        const asked = mealsToAsk(plans, [], TODAY)
        const keys = asked.map((m) => `${m.date}|${m.mealTagId}`)
        expect(new Set(keys).size).toBe(keys.length)
        for (const meal of asked) {
          for (const p of meal.plans) {
            expect(p.plannedOn).toBe(meal.date)
            expect(p.mealTagId).toBe(meal.mealTagId)
            expect(p.outcome).toBeNull()
            expect(p.plannedOn < TODAY).toBe(true)
          }
        }
      }),
      run,
    )
  })

  test('P-002: 自分に出るごちそうさまの聞き残しは、相手が送ったかどうかで変わらない', () => {
    const meal = fc.record({ date: day, mealTagId: mealTag, partnerDone: fc.boolean(), meDone: fc.boolean() })
    fc.assert(
      fc.property(fc.array(meal, { maxLength: 10 }), (list) => {
        const withPartner = list.map((m) => ({ ...m, finishedBy: [...(m.meDone ? [ME] : []), ...(m.partnerDone ? [PARTNER] : [])] }))
        const withoutPartner = list.map((m) => ({ ...m, finishedBy: m.meDone ? [ME] : [] }))
        expect(mealsToFinish(withPartner, ME, TODAY).length).toBe(mealsToFinish(withoutPartner, ME, TODAY).length)
      }),
      run,
    )
  })
})
