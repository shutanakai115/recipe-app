import type { Validation } from './log-input'

export const DAY_START_HOURS = [0, 1, 2, 3, 4, 5, 6]
export const DEFAULT_DAY_START = 5

const HOUR_MS = 3_600_000
const JAPAN_UTC_OFFSET = 9
const sinceDayStart = (dayStart: number, now: Date) => new Date(now.getTime() - dayStart * HOUR_MS)

export function localToday(dayStart: number, now = new Date()): string {
  const day = sinceDayStart(dayStart, now)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
}

export const todayInJapan = (dayStart: number, now = new Date()) =>
  sinceDayStart(dayStart - JAPAN_UTC_OFFSET, now).toISOString().slice(0, 10)

export function parseDayStart(raw: unknown): Validation<number> {
  const hour = DAY_START_HOURS.find((h) => h === raw)
  return hour === undefined ? { ok: false, error: '1日の始まりは0時から6時で選んでください' } : { ok: true, value: hour }
}
