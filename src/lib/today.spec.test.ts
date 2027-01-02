import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { DAY_START_HOURS, DEFAULT_DAY_START, localToday, parseDayStart, todayInJapan } from './today'

const japan = (day: string, time: string) => new Date(`${day}T${time}:00+09:00`)

describe('振る舞い(B)', () => {
  test('B-001: 1日の始まりは、決めていなければ朝5時。5時になるまでは、まだ前の日', () => {
    expect(todayInJapan(DEFAULT_DAY_START, japan('2027-01-03', '00:30'))).toBe('2027-01-02')
    expect(todayInJapan(DEFAULT_DAY_START, japan('2027-01-03', '04:59'))).toBe('2027-01-02')
    expect(todayInJapan(DEFAULT_DAY_START, japan('2027-01-03', '05:00'))).toBe('2027-01-03')
    expect(todayInJapan(DEFAULT_DAY_START, japan('2027-01-03', '23:59'))).toBe('2027-01-03')
  })

  test('B-002: 家で決めた時刻に次の日になる。4時にした家では、4時半はもう新しい日', () => {
    expect(todayInJapan(4, japan('2027-01-03', '03:59'))).toBe('2027-01-02')
    expect(todayInJapan(4, japan('2027-01-03', '04:30'))).toBe('2027-01-03')
    expect(todayInJapan(0, japan('2027-01-03', '00:00'))).toBe('2027-01-03')
  })

  test('B-003: 元日の0時半は、まだ大みそか', () => {
    expect(todayInJapan(5, japan('2027-01-01', '00:30'))).toBe('2026-12-31')
  })

  test('B-004: 端末の時計で決める「今日」も、同じ時刻に切り替わる', () => {
    expect(localToday(5, new Date(2027, 2, 1, 4, 59))).toBe('2027-02-28')
    expect(localToday(5, new Date(2027, 2, 1, 5, 0))).toBe('2027-03-01')
    expect(localToday(0, new Date(2027, 10, 12, 0, 0))).toBe('2027-11-12')
  })

  test('B-005: 1日の始まりは0時から6時の、ちょうどの時刻から選ぶ。ほかは選べない', () => {
    expect(DAY_START_HOURS).toEqual([0, 1, 2, 3, 4, 5, 6])
    for (const hour of DAY_START_HOURS) expect(parseDayStart(hour)).toEqual({ ok: true, value: hour })
    for (const raw of [-1, 7, 4.5, '5', null, undefined]) expect(parseDayStart(raw)).toMatchObject({ ok: false })
  })
})

const run = { seed: 20270102, numRuns: 500 }
const moment = fc.date({ min: new Date('2026-01-01T00:00:00Z'), max: new Date('2028-12-31T00:00:00Z'), noInvalidDate: true })
const hour = fc.constantFrom(...DAY_START_HOURS)

describe('プロパティ(P)', () => {
  test('P-001: 時刻が進んで「今日」が前に戻ることはない', () => {
    fc.assert(
      fc.property(hour, moment, moment, (start, a, b) => {
        const [earlier, later] = a <= b ? [a, b] : [b, a]
        expect(todayInJapan(start, earlier) <= todayInJapan(start, later)).toBe(true)
      }),
      run,
    )
  })

  test('P-002: 6時から24時までは、1日の始まりを何時にした家でも同じ日', () => {
    fc.assert(
      fc.property(hour, fc.integer({ min: 6 * 60, max: 24 * 60 - 1 }), (start, minutes) => {
        const now = new Date(japan('2027-01-03', '00:00').getTime() + minutes * 60_000)
        expect(todayInJapan(start, now)).toBe('2027-01-03')
      }),
      run,
    )
  })
})
