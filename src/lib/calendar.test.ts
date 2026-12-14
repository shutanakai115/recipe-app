import { describe, expect, test } from 'vitest'
import {
  addMonths,
  daysInMonth,
  firstWeekday,
  formatMonth,
  isMonth,
  monthGrid,
  monthRange,
  parseDaysSearch,
} from './calendar'

describe('月初の曜日', () => {
  test('日曜を0として数える', () => {
    expect(firstWeekday('2026-12')).toBe(2) // 2026-12-01 は火曜
    expect(firstWeekday('2026-02')).toBe(0) // 2026-02-01 は日曜
    expect(firstWeekday('2026-08')).toBe(6) // 2026-08-01 は土曜
  })
})

describe('月末', () => {
  test('30日と31日の月', () => {
    expect(daysInMonth('2026-11')).toBe(30)
    expect(daysInMonth('2026-12')).toBe(31)
  })

  test('うるう年の2月', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2028-02')).toBe(29)
    expect(daysInMonth('2100-02')).toBe(28) // 100で割り切れる年はうるう年でない
    expect(daysInMonth('2000-02')).toBe(29) // 400で割り切れる年はうるう年
  })
})

describe('monthGrid', () => {
  test('2026年12月は火曜始まりの5週', () => {
    const weeks = monthGrid('2026-12')
    expect(weeks).toHaveLength(5)
    expect(weeks[0]).toEqual([null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
    expect(weeks[4]).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null])
  })

  test('日曜始まりの28日の2月はちょうど4週', () => {
    const weeks = monthGrid('2026-02')
    expect(weeks).toHaveLength(4)
    expect(weeks[0]![0]).toBe('2026-02-01')
    expect(weeks[3]![6]).toBe('2026-02-28')
  })

  test('うるう年の2月は29日まで並ぶ', () => {
    expect(monthGrid('2028-02').flat().filter(Boolean).at(-1)).toBe('2028-02-29')
  })

  test('土曜始まりの31日の月は6週', () => {
    expect(monthGrid('2026-08')).toHaveLength(6)
  })
})

describe('月の移動と範囲', () => {
  test('年をまたぐ', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2026-05', -17)).toBe('2024-12')
  })

  test('範囲の終わりは翌月1日', () => {
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2027-01-01' })
  })

  test('表示と形の検査', () => {
    expect(formatMonth('2026-03')).toBe('2026年3月')
    expect(isMonth('2026-12')).toBe(true)
    expect(isMonth('2026-13')).toBe(false)
    expect(isMonth('2026-1')).toBe(false)
  })
})

describe('parseDaysSearch', () => {
  test('day だけならその月を開く', () => {
    expect(parseDaysSearch({ day: '2026-11-03' })).toEqual({ month: '2026-11', day: '2026-11-03' })
  })

  test('month と食い違う day は捨てる', () => {
    expect(parseDaysSearch({ month: '2026-12', day: '2026-11-03' })).toEqual({ month: '2026-12' })
  })

  test('形の違う値は捨てる', () => {
    expect(parseDaysSearch({ month: '2026-13', day: '2026-02-30' })).toEqual({})
  })
})
