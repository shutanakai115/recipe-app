import { isIsoDate } from './dates'

// 月は 'YYYY-MM'。日付の計算はすべて UTC の暦で行い、端末のタイムゾーンに左右されないようにする

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

export function isMonth(value: unknown): value is string {
  return typeof value === 'string' && MONTH_RE.test(value)
}

function parts(month: string) {
  return { year: Number(month.slice(0, 4)), month: Number(month.slice(5, 7)) }
}

const pad = (n: number) => String(n).padStart(2, '0')

export function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7)
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

export function daysInMonth(month: string): number {
  const { year, month: m } = parts(month)
  return m === 2 && isLeapYear(year) ? 29 : DAYS[m - 1]!
}

// 0 = 日曜
export function firstWeekday(month: string): number {
  const { year, month: m } = parts(month)
  return new Date(Date.UTC(year, m - 1, 1)).getUTCDay()
}

export function addMonths(month: string, delta: number): string {
  const { year, month: m } = parts(month)
  const index = year * 12 + (m - 1) + delta
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${pad((index % 12) + 1)}`
}

// 月の日付の範囲。to は翌月1日(含まない)。cooked_on の文字列比較に使う
export function monthRange(month: string) {
  return { from: `${month}-01`, to: `${addMonths(month, 1)}-01` }
}

// 日曜始まりの週の並び。月の外のマスは null
export function monthGrid(month: string): (string | null)[][] {
  const cells: (string | null)[] = Array.from({ length: firstWeekday(month) }, () => null)
  for (let day = 1; day <= daysInMonth(month); day++) cells.push(`${month}-${pad(day)}`)
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

export function formatMonth(month: string): string {
  const { year, month: m } = parts(month)
  return `${year}年${m}月`
}

export type DaysSearch = { month?: string; day?: string }

// ?day= だけなら、その日の月を開く。?month= と食い違う ?day= は捨てる
export function parseDaysSearch(search: Record<string, unknown>): DaysSearch {
  const day = isIsoDate(search.day) ? search.day : undefined
  const month = isMonth(search.month) ? search.month : day ? monthOf(day) : undefined
  return {
    ...(month ? { month } : {}),
    ...(day && month === monthOf(day) ? { day } : {}),
  }
}
