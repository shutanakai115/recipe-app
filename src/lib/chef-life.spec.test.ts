import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { type Chef, NEWBORN, STAGES } from './chef'
import {
  type ChefForm,
  type LoggedDish,
  type MealRecord,
  REOPEN_GAP_MS,
  chefDishOf,
  cook,
  cookDaysOf,
  countsAsOpen,
  formNow,
  growUp,
  timesBefore,
} from './chef-life'
import { addDays } from './dates'

const START = '2026-12-01'
const logged = (dishId: string, order: number, more: Partial<LoggedDish> = {}): LoggedDish => ({
  dishId,
  memos: [],
  cooks: 1,
  logged: order,
  ...more,
})
const meal = (offset: number, more: Partial<MealRecord> = {}): MealRecord => ({
  on: addDays(START, offset),
  slot: 'dinner',
  finished: true,
  dishes: [logged('a', 1)],
  ...more,
})
const sequence = (...values: number[]) => {
  const queue = [...values]
  return () => queue.shift()!
}
const cookDays = (count: number) =>
  cookDaysOf(Array.from({ length: count }, (_, i) => meal(i + 1, { dishes: [logged(`d${i % 2}`, i)] })))
const toddler: Chef = { stage: 'toddler', mood: 'calm', temper: 'mellow', hidden: null, shiny: false }
const head: Chef = { stage: 'head', mood: 'calm', way: 'devoted', temper: 'craftsman', hidden: null, shiny: false }
const MINUTE = 60 * 1000

describe('振る舞い(B)', () => {
  describe('料理した日', () => {
    test('B-001: 料理した日は、ごちそうさまを1回でも送った食事のある日。いただきますだけの食事は数えない', () => {
      expect(cookDaysOf([meal(0), meal(1, { finished: false })])).toEqual([
        { on: addDays(START, 0), dishes: [{ dishId: 'a', slot: 'dinner', memos: [], cooks: 1 }] },
      ])
    })

    test('B-002: 同じ日の食事はまとめて1日になり、料理は食事の時間・失敗などのメモ・作った人数を持ったまま並ぶ', () => {
      const days = cookDaysOf([
        meal(0, { slot: 'breakfast', dishes: [logged('a', 1)] }),
        meal(0, { slot: 'late', dishes: [logged('b', 2, { memos: ['failed'], cooks: 2 })] }),
      ])
      expect(days).toEqual([
        {
          on: addDays(START, 0),
          dishes: [
            { dishId: 'a', slot: 'breakfast', memos: [], cooks: 1 },
            { dishId: 'b', slot: 'late', memos: ['failed'], cooks: 2 },
          ],
        },
      ])
    })
  })

  describe('シェフが作る料理', () => {
    test('B-003: シェフが作るのは、その食事でいちばん先に記録した料理', () => {
      expect(chefDishOf([logged('b', 5), logged('a', 2), logged('c', 9)])).toBe('a')
    })

    test('B-004: 料理の無い食事では、シェフは何も作らない', () => {
      expect(chefDishOf([])).toBeUndefined()
    })

    test('B-005: 腕前に数えるのは、今のシェフがその料理を作った回数。ほかの料理や、前の子が作った分は数えない', () => {
      const cooked = [
        { chefId: 'now', dishId: 'a' },
        { chefId: 'now', dishId: 'a' },
        { chefId: 'now', dishId: 'b' },
        { chefId: 'before', dishId: 'a' },
      ]
      expect(timesBefore(cooked, 'now', 'a')).toBe(2)
      expect(timesBefore(cooked, 'new', 'a')).toBe(0)
    })

    test('B-006: 出来は今の段と腕前の確率で引き、ちょっとした出来事はそのあと別に引く', () => {
      expect(cook('baby', 0, sequence(0.59, 0.01))).toEqual({ outcome: 'burnt', happening: true })
      expect(cook('baby', 3, sequence(0.5, 0.5))).toEqual({ outcome: 'plain', happening: false })
      expect(cook('baby', 0, sequence(0.5, 0.5))).toEqual({ outcome: 'burnt', happening: false })
      expect(cook('head', 0, sequence(0.5, 0.5))).toEqual({ outcome: 'plain', happening: false })
      expect(cook('baby', 0, sequence(0.96, 0.5))).toEqual({ outcome: 'great', happening: false })
    })
  })

  describe('アプリを開いた回数', () => {
    test('B-007: 同じ人が30分以内に開き直した分は数えない。30分を過ぎれば数える', () => {
      const at = 1_000 * MINUTE
      expect(countsAsOpen(at, at + 29 * MINUTE)).toBe(false)
      expect(countsAsOpen(at, at + REOPEN_GAP_MS)).toBe(false)
      expect(countsAsOpen(at, at + REOPEN_GAP_MS + 1)).toBe(true)
    })

    test('B-008: その人が初めて開いたときは数える', () => {
      expect(countsAsOpen(null, 0)).toBe(true)
    })
  })

  describe('段と進化', () => {
    test('B-009: 生まれたばかりの子は赤ちゃんで、生まれた日に料理した日も1日目に数える', () => {
      const now = formNow(START, [])
      expect(now.chef).toEqual(NEWBORN)
      const fromBirth = cookDaysOf(Array.from({ length: 6 }, (_, i) => meal(i)))
      expect(growUp(now, { days: fromBirth, opens: 0 }, sequence(0, 0.5))?.on).toBe(addDays(START, 5))
      expect(growUp(now, { days: fromBirth.slice(1), opens: 0 }, sequence(0, 0.5))).toBeNull()
    })

    test('B-010: 今の姿は、いちばん進んだ段のもの(記録の並び順によらない)', () => {
      const later: ChefForm = { chef: head, since: addDays(START, 20) }
      const earlier: ChefForm = { chef: toddler, since: addDays(START, 5) }
      const middle: ChefForm = { chef: { ...head, stage: 'apprentice' }, since: addDays(START, 10) }
      expect(formNow(START, [later, earlier, middle])).toEqual(later)
      expect(formNow(START, [earlier, middle, later])).toEqual(later)
    })

    test('B-011: 段の始まりより後に料理した日が6日たまると進化し、次の段はその6日目の日から始まる(送った順によらない)', () => {
      const toddlerOf = { stage: 'toddler', mood: 'calm', temper: 'nightOwl', hidden: null, shiny: false }
      const sixth = addDays(START, 6)
      for (const days of [cookDays(6), cookDays(6).toReversed()]) {
        expect(growUp({ chef: NEWBORN, since: START }, { days, opens: 0 }, sequence(0, 0.5))).toEqual({ next: toddlerOf, on: sixth })
      }
    })

    test('B-012: 段の始まりより後に料理した日が5日なら、まだ進化しない。始まりの日やそれより前の日は数えない', () => {
      const growth = { days: cookDays(6), opens: 0 }
      expect(growUp({ chef: NEWBORN, since: addDays(START, 1) }, growth, sequence(0, 0.5))).toBeNull()
      expect(growUp({ chef: NEWBORN, since: START }, { days: cookDays(5), opens: 0 }, sequence(0, 0.5))).toBeNull()
    })

    test('B-013: 料理長の段で6日料理すると、6日目の日に卒業する', () => {
      expect(growUp({ chef: head, since: START }, { days: cookDays(6), opens: 0 }, sequence(0, 0.5))).toEqual({
        next: 'graduated',
        on: addDays(START, 6),
      })
    })
  })
})

describe('性質(P)', () => {
  const run = { seed: 20261224, numRuns: 200 }
  const record = fc.record({
    on: fc.integer({ min: 0, max: 9 }).map((o) => addDays(START, o)),
    slot: fc.constantFrom('breakfast', 'lunch', 'snack', 'dinner', 'late' as const),
    finished: fc.boolean(),
    dishes: fc.array(
      fc.record({ dishId: fc.constantFrom('a', 'b'), memos: fc.constant([]), cooks: fc.integer({ min: 1, max: 2 }), logged: fc.nat() }),
      { maxLength: 3 },
    ),
  })

  test('P-001: 料理した日は日付ごとに1つで、ごちそうさまを送った食事の料理が過不足なく入る', () => {
    fc.assert(
      fc.property(fc.array(record, { maxLength: 12 }), (meals) => {
        const days = cookDaysOf(meals)
        const finished = meals.filter((m) => m.finished)
        expect(days.map((d) => d.on).toSorted()).toEqual([...new Set(finished.map((m) => m.on))].toSorted())
        expect(days.flatMap((d) => d.dishes).length).toBe(finished.flatMap((m) => m.dishes).length)
      }),
      run,
    )
  })

  test('P-002: 毎日ごちそうさまを送り続けると、6日ごとに段が1つずつ進み、30日目で卒業する', () => {
    const rolls = fc.array(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), { minLength: 20, maxLength: 20 })
    fc.assert(
      fc.property(rolls, (values) => {
        const random = sequence(...values)
        let now = formNow(START, [])
        const stages: string[] = []
        for (let i = 1; i <= 30; i++) {
          const today = addDays(START, i)
          const days = cookDaysOf(Array.from({ length: i }, (_, k) => meal(k + 1, { dishes: [logged(`d${k % 3}`, k)] })))
          const grown = growUp(now, { days, opens: 0 }, random)
          if (grown === null) continue
          expect(i % 6).toBe(0)
          expect(grown.on).toBe(today)
          if (grown.next === 'graduated') {
            expect(i).toBe(30)
            stages.push('graduated')
            break
          }
          now = { chef: grown.next, since: grown.on }
          stages.push(now.chef.stage)
        }
        expect(stages).toEqual([...STAGES.slice(1), 'graduated'])
      }),
      run,
    )
  })
})
