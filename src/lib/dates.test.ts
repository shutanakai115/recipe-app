import { expect, test } from 'vitest'
import { addDays, agoLabel, daysAgoText, formatDay, isIsoDate, todayInJapan } from './dates'

test('isIsoDate は実在する日付だけ通す', () => {
  expect(isIsoDate('2026-12-14')).toBe(true)
  expect(isIsoDate('2026-02-30')).toBe(false)
  expect(isIsoDate('2026-1-1')).toBe(false)
  expect(isIsoDate(20261214)).toBe(false)
})

test('formatDay は月/日(曜)', () => {
  expect(formatDay('2026-12-14')).toBe('12/14(月)')
})

test('agoLabel', () => {
  expect(agoLabel('2026-12-14', '2026-12-14')).toBe('今日')
  expect(agoLabel('2026-12-13', '2026-12-14')).toBe('昨日')
  expect(agoLabel('2026-12-10', '2026-12-14')).toBe('4日前')
  expect(agoLabel('2026-11-30', '2026-12-14')).toBe('2週間前')
  expect(agoLabel('2026-09-20', '2026-12-14')).toBe('2か月前')
})

test('addDays は月と年をまたぐ', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
})

test('daysAgoText は日数のまま', () => {
  expect(daysAgoText('2026-09-20', '2026-12-14')).toBe('85日前')
  expect(daysAgoText('2026-12-13', '2026-12-14')).toBe('昨日')
  expect(daysAgoText('2026-12-14', '2026-12-14')).toBe('今日')
})

test('todayInJapan は UTC の夜でも日本の日付', () => {
  expect(todayInJapan(new Date('2026-12-14T16:30:00Z'))).toBe('2026-12-15')
})
