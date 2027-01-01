import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { addDays } from './dates'
import { MEAL_SLOTS, type MealSlot } from './meal-slots'
import { sameMeal } from './meals'
import { dishRefOf, recordStep } from './record'

const TODAY = '2027-01-02'
const DINNER = { date: TODAY, meal: 'dinner' as MealSlot }
const DISHES = [
  { id: 'd-hoikoro', name: '回鍋肉' },
  { id: 'd-curry', name: 'カレー' },
]
const YAKISOBA = { name: '焼きそば' }
const HOIKORO = { dishId: 'd-hoikoro' }

const plan = (dishId: string, over: { plannedOn?: string; meal?: MealSlot; outcome?: string | null } = {}) => ({
  dishId,
  plannedOn: TODAY,
  meal: 'dinner' as MealSlot,
  outcome: null as string | null,
  ...over,
})
const day = (over: Partial<Parameters<typeof recordStep<ReturnType<typeof plan>>>[2]> = {}) => ({ meals: [], plans: [], logs: [], ...over })

describe('振る舞い(B)', () => {
  test('B-001: 「もう作った」は、名前があれば記録できる。名前が空なら料理は決まらない', () => {
    expect(dishRefOf(' 焼きそば ', DISHES)).toEqual(YAKISOBA)
    expect(dishRefOf('  ', DISHES)).toBeNull()
  })

  test('B-002: 一覧にある名前なら、その料理の記録になる。かなの違いは同じ名前とみなし、ぴったり同じ名前を先に選ぶ', () => {
    expect(dishRefOf('回鍋肉', DISHES)).toEqual(HOIKORO)
    expect(dishRefOf('かれー', DISHES)).toEqual({ dishId: 'd-curry' })
    expect(dishRefOf('かれー', [...DISHES, { id: 'd-kana', name: 'かれー' }])).toEqual({ dishId: 'd-kana' })
  })

  test('B-003: 予定のない今日や前の日の食事に記録すると、その食事が始まる', () => {
    expect(recordStep(DINNER, null, day(), TODAY)).toEqual({ kind: 'start', planned: null, ask: [] })
    expect(recordStep({ ...DINNER, date: addDays(TODAY, -1) }, null, day(), TODAY)).toMatchObject({ kind: 'start' })
  })

  test('B-004: 明日より先の食事は記録できない', () => {
    expect(recordStep({ ...DINNER, date: addDays(TODAY, 1) }, null, day(), TODAY)).toEqual({ kind: 'later' })
  })

  test('B-005: もう記録のある食事には、料理を足す', () => {
    const meals = [{ id: 'm-lunch', date: TODAY, meal: 'lunch' as MealSlot }, { id: 'm-dinner', ...DINNER }]
    const logs = [{ dishId: 'd-curry', mealId: 'm-dinner' }]
    expect(recordStep(DINNER, null, day({ meals, logs }), TODAY)).toEqual({ kind: 'add', mealId: 'm-dinner' })
  })

  test('B-006: 同じ食事にもう記録のある料理は、二重に記録しない。別の食事の記録なら足せる', () => {
    const meals = [{ id: 'm-dinner', ...DINNER }]
    expect(recordStep(DINNER, 'd-hoikoro', day({ meals, logs: [{ dishId: 'd-curry', mealId: 'm-dinner' }, { dishId: 'd-hoikoro', mealId: 'm-dinner' }] }), TODAY)).toEqual({ kind: 'already' })
    expect(recordStep(DINNER, 'd-hoikoro', day({ meals, logs: [{ dishId: 'd-hoikoro', mealId: 'm-lunch' }] }), TODAY)).toMatchObject({ kind: 'add' })
  })

  test('B-007: 同じ食事にほかの予定が残っていたら、どうするかをその場で聞く。ほかの食事の予定と、状態の付いた予定は聞かない', () => {
    const hoikoro = plan('d-hoikoro')
    const plans = [
      hoikoro,
      plan('d-curry', { meal: 'lunch' }),
      plan('d-curry', { plannedOn: addDays(TODAY, 1) }),
      plan('d-curry', { outcome: 'skipped' }),
    ]
    expect(recordStep(DINNER, null, day({ plans }), TODAY)).toEqual({ kind: 'start', planned: null, ask: [hoikoro] })
  })

  test('B-008: 予定にある料理を記録したら、その予定を作ったことにする。その予定は聞かない', () => {
    const hoikoro = plan('d-hoikoro')
    const curry = plan('d-curry')
    expect(recordStep(DINNER, 'd-hoikoro', day({ plans: [curry, hoikoro] }), TODAY)).toEqual({ kind: 'start', planned: hoikoro, ask: [curry] })
  })
})

describe('性質(P)', () => {
  test('P-001: 食事を始めるとき、残っている予定は「作ったことにする」か「聞く」のどちらかに1回だけ入る', () => {
    const anyPlan = fc.record({
      dishId: fc.constantFrom('d-hoikoro', 'd-curry'),
      plannedOn: fc.integer({ min: -2, max: 2 }).map((n) => addDays(TODAY, n)),
      meal: fc.constantFrom(...MEAL_SLOTS),
      outcome: fc.constantFrom(null, null, 'cooked', 'skipped'),
    })
    fc.assert(
      fc.property(fc.array(anyPlan, { maxLength: 20 }), fc.constantFrom('d-hoikoro', null), (plans, dishId) => {
        const step = recordStep(DINNER, dishId, day({ plans }), TODAY)
        if (step.kind !== 'start') throw new Error(step.kind)
        const given = [...(step.planned ? [step.planned] : []), ...step.ask]
        const open = plans.filter((p) => p.outcome === null && sameMeal({ date: p.plannedOn, meal: p.meal }, DINNER))
        expect(given).toHaveLength(open.length)
        expect(new Set(given)).toEqual(new Set(open))
      }),
      { seed: 20270102, numRuns: 300 },
    )
  })
})
