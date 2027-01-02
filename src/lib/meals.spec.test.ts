import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { addDays } from './dates'
import {
  type PlanFate,
  asksToStart,
  canFinishMeal,
  canStartMeal,
  coversPlans,
  finishProgress,
  mealsToAsk,
  mealsToFinish,
  planForDish,
} from './meals'
import { MEAL_SLOTS, type MealSlot } from './meal-slots'
import { ASK_DAYS } from './plans'

const TODAY = '2026-12-15'
const YESTERDAY = '2026-12-14'
const TOMORROW = '2026-12-16'
const DINNER: MealSlot = 'dinner'
const LUNCH: MealSlot = 'lunch'
const ME = 'm-shuta'
const PARTNER = 'm-partner'

const plan = (id: string, plannedOn: string, meal: MealSlot, outcome: string | null = null) => ({
  id,
  plannedOn,
  meal,
  outcome,
})

describe('振る舞い(B)', () => {
  test('B-001: 明日以降の食事には、作ったかどうかを聞かない(いただきますを出さない・押せない)', () => {
    expect(asksToStart(TOMORROW, 1, TODAY)).toBe(false)
    expect(canStartMeal(TOMORROW, TODAY)).toMatchObject({ ok: false, status: 409 })
  })

  test('B-002: 今日の食事は、作っていない予定が残っているあいだ、いただきますを押せる', () => {
    expect(asksToStart(TODAY, 1, TODAY)).toBe(true)
    expect(canStartMeal(TODAY, TODAY)).toEqual({ ok: true })
  })

  test('B-003: 予定が残っていない食事には、いただきますを出さない', () => {
    expect(asksToStart(TODAY, 0, TODAY)).toBe(false)
  })

  test('B-004: 前の日の、作ったかどうかが分からない予定は、あとからいただきますを押せる', () => {
    expect(asksToStart(YESTERDAY, 1, TODAY)).toBe(true)
    expect(canStartMeal(YESTERDAY, TODAY)).toEqual({ ok: true })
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

  test('B-008: 作ったかどうかが分からない予定は、次の日に食事ごとにまとめて聞く。いただきますを押した食事に残った予定も聞く', () => {
    const plans = [plan('p1', YESTERDAY, DINNER), plan('p2', YESTERDAY, DINNER), plan('p3', YESTERDAY, LUNCH)]
    const asked = mealsToAsk(plans, TODAY)
    expect(asked).toHaveLength(2)
    expect(asked.find((m) => m.meal === DINNER)?.plans.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(asked.find((m) => m.meal === LUNCH)?.plans.map((p) => p.id)).toEqual(['p3'])
  })

  test('B-009: 今日と明日以降の食事、状態の付いた予定は聞かない', () => {
    const plans = [
      plan('today', TODAY, DINNER),
      plan('tomorrow', TOMORROW, DINNER),
      plan('skipped', YESTERDAY, LUNCH, 'skipped'),
    ]
    expect(mealsToAsk(plans, TODAY)).toEqual([])
  })

  test('B-010: 聞くのは7日前まで。新しい日から順に聞く', () => {
    expect(ASK_DAYS).toBe(7)
    const old = addDays(TODAY, -ASK_DAYS)
    const tooOld = addDays(TODAY, -ASK_DAYS - 1)
    const asked = mealsToAsk([plan('a', old, DINNER), plan('b', YESTERDAY, DINNER), plan('c', tooOld, DINNER)], TODAY)
    expect(asked.map((m) => m.date)).toEqual([YESTERDAY, old])
  })

  test('B-012: ごちそうさまを送っていない人には、次の日に自分の分だけ出す。相手が送ったかどうかは見ない', () => {
    const meals = [
      { date: YESTERDAY, meal: DINNER, finishedBy: [PARTNER] },
      { date: YESTERDAY, meal: LUNCH, finishedBy: [ME] },
    ]
    expect(mealsToFinish(meals, ME, TODAY).map((m) => m.meal)).toEqual([DINNER])
    expect(mealsToFinish(meals, PARTNER, TODAY).map((m) => m.meal)).toEqual([LUNCH])
  })

  test('B-013: ごちそうさまの聞き残しは、新しい日から順に出す', () => {
    const older = addDays(TODAY, -2)
    const meals = [
      { date: older, meal: DINNER, finishedBy: [] },
      { date: YESTERDAY, meal: DINNER, finishedBy: [] },
    ]
    expect(mealsToFinish(meals, ME, TODAY).map((m) => m.date)).toEqual([YESTERDAY, older])
  })

  test('B-014: 今日の食事のごちそうさまは、上の枠には出さない(食事の枠のボタンから送る)', () => {
    expect(mealsToFinish([{ date: TODAY, meal: DINNER, finishedBy: [] }], ME, TODAY)).toEqual([])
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

  test('B-016: 予定にある料理を「作った！」で入れると、2つに増えず、その予定が「作った」になる', () => {
    const open = [
      { id: 'p1', dishId: 'd-shogayaki', dishName: '豚の生姜焼き' },
      { id: 'p2', dishId: 'd-yakisoba', dishName: '焼きそば' },
    ]
    expect(planForDish(open, { name: '焼きそば' })?.id).toBe('p2')
    expect(planForDish(open, { dishId: 'd-yakisoba' })?.id).toBe('p2')
  })

  test('B-017: 予定にない料理を「作った！」で入れても、残っている予定はそのまま残る', () => {
    const open = [{ id: 'p1', dishId: 'd-shogayaki', dishName: '豚の生姜焼き' }]
    expect(planForDish(open, { name: '焼きそば' })).toBeNull()
    expect(planForDish(open, { dishId: 'd-yakisoba' })).toBeNull()
  })
})

const run = { seed: 20261215, numRuns: 300 }
const day = fc.integer({ min: -ASK_DAYS - 3, max: 3 }).map((n) => addDays(TODAY, n))
const mealTag = fc.constantFrom(...MEAL_SLOTS)
const anyPlan = fc.record({
  id: fc.uuid(),
  plannedOn: day,
  meal: mealTag,
  outcome: fc.constantFrom(null, null, 'cooked', 'skipped'),
})

describe('プロパティ(P)', () => {
  test('P-001: 聞く食事どうしは重ならず、中の予定はどれもその食事の、状態の付いていない過去の予定', () => {
    fc.assert(
      fc.property(fc.array(anyPlan, { maxLength: 30 }), (plans) => {
        const asked = mealsToAsk(plans, TODAY)
        const keys = asked.map((m) => `${m.date}|${m.meal}`)
        expect(new Set(keys).size).toBe(keys.length)
        for (const meal of asked) {
          for (const p of meal.plans) {
            expect(p.plannedOn).toBe(meal.date)
            expect(p.meal).toBe(meal.meal)
            expect(p.outcome).toBeNull()
            expect(p.plannedOn < TODAY).toBe(true)
          }
        }
      }),
      run,
    )
  })

  test('P-002: 自分に出るごちそうさまの聞き残しは、相手が送ったかどうかで変わらない', () => {
    const meal = fc.record({ date: day, meal: mealTag, partnerDone: fc.boolean(), meDone: fc.boolean() })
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
