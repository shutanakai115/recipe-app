import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { addDays } from './dates'
import { summarizeReactions } from './dishes'
import { SERVINGS_MAX, parsePlanInput, parsePlanPatch, suggestDishes } from './plans'
import { DEFAULT_TAGS } from './tags'

const date = '2026-12-20'
const dish = (id: string, score: number, lastCookedOn: string | null) => ({
  id,
  name: id,
  score,
  disliked: false,
  lastCookedOn,
})
const rated = (id: string, ratings: string[], lastCookedOn = '2026-11-01') => {
  const { score, disliked } = summarizeReactions(
    ratings.map((name) => {
      const tag = DEFAULT_TAGS.rating.find((t) => t.name === name)!
      return { tagId: tag.key, name, key: tag.key }
    }),
  )
  return { id, name: id, score, disliked, lastCookedOn }
}
const suggested = (dishes: { id: string; name: string; score: number; disliked: boolean; lastCookedOn: string | null }[]) =>
  suggestDishes(dishes, [], date).map((d) => d.id)

describe('振る舞い(B)', () => {
  test('B-001: 予定には時間が必ず付く。時間を外した予定は作れず、あとから時間を空にもできない', () => {
    expect(parsePlanInput({ plannedOn: '2026-12-18', dishId: 'd1', meal: null })).toMatchObject({ ok: false })
    expect(parsePlanInput({ plannedOn: '2026-12-18', dishId: 'd1', meal: '' })).toMatchObject({ ok: false })
    expect(parsePlanPatch({ meal: null })).toMatchObject({ ok: false })
    expect(parsePlanPatch({ meal: undefined })).toMatchObject({ ok: false })
  })

  test('B-002: 時間を選ばずに献立に追加すると、時間は夕食になる。選べばその時間になる', () => {
    expect(parsePlanInput({ plannedOn: '2026-12-18', dishId: 'd1' })).toMatchObject({ ok: true, value: { meal: 'dinner' } })
    expect(parsePlanInput({ plannedOn: '2026-12-18', dishId: 'd1', meal: 'lunch' })).toMatchObject({ ok: true, value: { meal: 'lunch' } })
    expect(parsePlanPatch({ meal: 'breakfast' })).toEqual({ ok: true, value: { meal: 'breakfast' } })
  })

  test('B-003: 作ったことの無い料理は、点数が高くてもおすすめに出ない', () => {
    expect(suggestDishes([dish('never', 2, null), dish('old', 1, '2026-10-01')], [], date).map((d) => d.id)).toEqual([
      'old',
    ])
  })

  test('B-004: 予定の人数は1〜20人。0人や21人にはできない', () => {
    const plan = (servings: number) => parsePlanInput({ plannedOn: date, dishId: 'd1', servings })
    expect(plan(1)).toMatchObject({ ok: true, value: { servings: 1 } })
    expect(plan(SERVINGS_MAX)).toMatchObject({ ok: true, value: { servings: SERVINGS_MAX } })
    expect(plan(0)).toMatchObject({ ok: false })
    expect(plan(SERVINGS_MAX + 1)).toMatchObject({ ok: false })
    expect(parsePlanPatch({ servings: SERVINGS_MAX })).toEqual({ ok: true, value: { servings: SERVINGS_MAX } })
    expect(parsePlanPatch({ servings: SERVINGS_MAX + 1 })).toMatchObject({ ok: false })
  })

  test('B-005: 料理を選んでいなければ、入れた名前で新しい料理として予定に入る', () => {
    for (const dishId of [undefined, '', 123]) {
      expect(parsePlanInput({ plannedOn: date, dishId, name: '肉じゃが' })).toMatchObject({
        ok: true,
        value: { dish: { name: '肉じゃが' } },
      })
    }
  })

  test('B-006: おすすめに出るのは、点数が +1 以上の料理', () => {
    expect(suggested([rated('最高とsoso', ['最高', 'soso'])])).toEqual(['最高とsoso'])
    expect(suggested([rated('リピありとsoso', ['リピあり', 'soso'])])).toEqual([])
    expect(suggested([rated('評価なし', [])])).toEqual([])
  })

  test('B-007: 苦手が1件でも付いた料理は、点数が +1 以上でもおすすめに出ない', () => {
    expect(suggested([rated('苦手あり', ['最高', '最高', '最高', '苦手'])])).toEqual([])
  })

  test('B-008: おすすめは点数の高い順。同点なら最後に作った日が古い順、次に名前の順', () => {
    const dishes = [
      rated('c', ['リピあり'], '2026-11-01'),
      rated('b', ['リピあり'], '2026-11-01'),
      rated('a', ['リピあり'], '2026-10-01'),
      rated('d', ['最高', 'リピあり'], '2026-12-01'),
    ]
    expect(suggested(dishes)).toEqual(['d', 'a', 'b', 'c'])
  })

  test('B-009: 最後に作ってから14日たっていない料理と、その日の前後7日に予定のある料理は、おすすめに出ない', () => {
    const dishes = [
      rated('13日前', ['最高'], addDays(date, -13)),
      rated('14日前', ['最高'], addDays(date, -14)),
      rated('7日前に予定', ['最高']),
      rated('7日後に予定', ['最高']),
      rated('8日後に予定', ['最高']),
    ]
    const plans = [
      { dishId: '7日前に予定', plannedOn: addDays(date, -7) },
      { dishId: '7日後に予定', plannedOn: addDays(date, 7) },
      { dishId: '8日後に予定', plannedOn: addDays(date, 8) },
    ]
    expect(suggestDishes(dishes, plans, date).map((d) => d.id).sort()).toEqual(['14日前', '8日後に予定'].sort())
  })
})

const run = { seed: 20261216, numRuns: 300 }

const cookedOn = fc.integer({ min: 14, max: 400 }).map((n) => addDays(date, -n))
const dishes = fc.uniqueArray(
  fc.record({
    id: fc.string({ minLength: 1 }),
    score: fc.integer({ min: 2, max: 4 }).map((n) => n / 2),
    lastCookedOn: cookedOn,
  }),
  { selector: (d) => d.id, maxLength: 12 },
)

describe('プロパティ(P)', () => {
  test('P-001: おすすめは、点数の高い順、同じなら長く作っていない順に並ぶ', () => {
    fc.assert(
      fc.property(dishes, (ds) => {
        const out = suggestDishes(
          ds.map((d) => ({ ...d, name: d.id, disliked: false })),
          [],
          date,
        )
        for (const [i, b] of out.entries()) {
          const a = out[i - 1]
          if (!a) continue
          expect(a.score > b.score || (a.score === b.score && a.lastCookedOn <= b.lastCookedOn)).toBe(true)
        }
      }),
      run,
    )
  })
})
