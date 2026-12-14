import { addDays, isIsoDate } from './dates'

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

// 日曜始まりの週の最初の日
export function weekStart(day: string): string {
  return addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay())
}

export function weekDates(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

// 月をめくったときの日。同じ日にち(無ければその月の最後の日)、今月に戻ったら今日
export function shiftMonth(day: string, delta: number, today: string): string {
  const month = addMonths(monthOf(day), delta)
  if (month === monthOf(today)) return today
  const date = Math.min(Number(day.slice(8)), daysInMonth(month))
  return `${month}-${pad(date)}`
}

export const CALENDAR_VIEWS = ['week', 'month'] as const
export type CalendarView = (typeof CALENDAR_VIEWS)[number]

// トップの URL。?day= が無ければ今日、?view= が無ければ週
export function parseHomeSearch(search: Record<string, unknown>, today: string) {
  const day = isIsoDate(search.day) ? search.day : today
  const view: CalendarView = search.view === 'month' ? 'month' : 'week'
  return { day, view }
}
