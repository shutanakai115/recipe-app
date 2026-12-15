import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { addDays } from './dates'
import { SERVINGS_MAX, parsePlanInput, parsePlanPatch, suggestDishes } from './plans'

const date = '2026-12-20'
const dish = (id: string, liked: number, lastCookedOn: string | null) => ({
  id,
  name: id,
  liked,
  disliked: false,
  lastCookedOn,
})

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

  test('B-003: 作ったことの無い料理は、リピありが付いていてもおすすめに出ない', () => {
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
})

const run = { seed: 20261216, numRuns: 300 }

const cookedOn = fc.integer({ min: 14, max: 400 }).map((n) => addDays(date, -n))
const dishes = fc.uniqueArray(
  fc.record({ id: fc.string({ minLength: 1 }), liked: fc.integer({ min: 1, max: 5 }), lastCookedOn: cookedOn }),
  { selector: (d) => d.id, maxLength: 12 },
)

describe('プロパティ(P)', () => {
  test('P-001: おすすめは、好評(リピあり・最高)の多い順、同じなら長く作っていない順に並ぶ', () => {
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
          expect(a.liked > b.liked || (a.liked === b.liked && a.lastCookedOn <= b.lastCookedOn)).toBe(true)
        }
      }),
      run,
    )
  })
})
