import { describe, expect, test } from 'vitest'
import { MEAL_SLOTS, MEAL_SLOT_NAMES, mealSlotAt, parseMealSlot } from './meal-slots'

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

  test('B-003: 今日に入れるときは、今の時刻に合う時間を先に選んでおく。10時までは朝食、15時までは昼食、22時までは夕食、そのあとは夜食', () => {
    const at = (hour: number) => MEAL_SLOT_NAMES[mealSlotAt(hour, 5)]
    expect([5, 9].map(at)).toEqual(['朝食', '朝食'])
    expect([10, 14].map(at)).toEqual(['昼食', '昼食'])
    expect([15, 21].map(at)).toEqual(['夕食', '夕食'])
    expect([22, 23].map(at)).toEqual(['夜食', '夜食'])
  })

  test('B-004: 日付が変わっても、1日の始まりまでは夜食。4時に始まる家では、4時半は朝食', () => {
    expect(mealSlotAt(0, 5)).toBe('late')
    expect(mealSlotAt(4, 5)).toBe('late')
    expect(mealSlotAt(4, 4)).toBe('breakfast')
    expect(mealSlotAt(0, 0)).toBe('breakfast')
  })
})
