import { describe, expect, test } from 'vitest'
import { MEAL_SLOTS, MEAL_SLOT_NAMES, parseMealSlot } from './meal-slots'

describe('振る舞い(B)', () => {
  test('B-001: 時間は朝食・昼食・間食・夕食・夜食の5つで、この順に並ぶ', () => {
    expect(MEAL_SLOTS.map((s) => MEAL_SLOT_NAMES[s])).toEqual(['朝食', '昼食', '間食', '夕食', '夜食'])
  })

  test('B-002: 時間はこの5つから選ぶ。ほかの時間は足せない', () => {
    expect(MEAL_SLOTS.every((s) => parseMealSlot(s).ok)).toBe(true)
    expect(parseMealSlot('bento')).toMatchObject({ ok: false })
    expect(parseMealSlot('夕食')).toMatchObject({ ok: false })
    expect(parseMealSlot(null)).toMatchObject({ ok: false })
  })
})
