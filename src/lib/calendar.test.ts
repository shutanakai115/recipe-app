import { describe, expect, test } from 'vitest'
import {
  addMonths,
  daysInMonth,
  formatMonth,
  isMonth,
  monthRange,
  parseHomeSearch,
  shiftMonth,
  weekDates,
  weekStart,
} from './calendar'

describe('月末', () => {
  test('30日と31日の月', () => {
    expect(daysInMonth('2026-11')).toBe(30)
    expect(daysInMonth('2026-12')).toBe(31)
  })

  test('うるう年の2月', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2028-02')).toBe(29)
    expect(daysInMonth('2100-02')).toBe(28)
    expect(daysInMonth('2000-02')).toBe(29)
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

describe('週と月のめくり', () => {
  test('週は日曜始まりで、月や年をまたぐ', () => {
    expect(weekStart('2026-12-15')).toBe('2026-12-13')
    expect(weekStart('2026-12-13')).toBe('2026-12-13')
    expect(weekStart('2027-01-01')).toBe('2026-12-27')
    expect(weekDates('2026-12-27')).toEqual([
      '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02',
    ])
  })

  test('月をめくると同じ日にち、無ければ月末、今月に戻ると今日', () => {
    const today = '2026-12-15'
    expect(shiftMonth('2026-12-15', 1, today)).toBe('2027-01-15')
    expect(shiftMonth('2027-01-31', 1, today)).toBe('2027-02-28')
    expect(shiftMonth('2027-01-03', -1, today)).toBe('2026-12-15')
  })
})

describe('トップの URL', () => {
  test('日が無ければ今日、表示が無ければ週', () => {
    expect(parseHomeSearch({}, '2026-12-15')).toEqual({ day: '2026-12-15', view: 'week' })
    expect(parseHomeSearch({ day: '2026-11-03', view: 'month' }, '2026-12-15')).toEqual({
      day: '2026-11-03',
      view: 'month',
    })
    expect(parseHomeSearch({ day: '2026-02-30', view: 'year' }, '2026-12-15')).toEqual({
      day: '2026-12-15',
      view: 'week',
    })
  })
})
