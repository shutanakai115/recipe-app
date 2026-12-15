export const READS_PER_MINUTE = 10
export const READS_PER_DAY = 100

const MINUTE_MS = 60_000
const JST_OFFSET_MS = 9 * 60 * 60 * 1000

export type ReadUsage = { day: string; dayCount: number; minuteStart: number; minuteCount: number }
export type ReadLimit = 'minute' | 'day'
export type ReadQuota = { ok: true; next: ReadUsage } | { ok: false; limit: ReadLimit }

export const jstDay = (now: number) => new Date(now + JST_OFFSET_MS).toISOString().slice(0, 10)

export function takeRead(usage: ReadUsage | undefined, now: number): ReadQuota {
  const day = jstDay(now)
  const dayCount = usage?.day === day ? usage.dayCount : 0
  const sameMinute = usage !== undefined && now - usage.minuteStart < MINUTE_MS
  const minuteCount = sameMinute ? usage.minuteCount : 0
  if (dayCount >= READS_PER_DAY) return { ok: false, limit: 'day' }
  if (minuteCount >= READS_PER_MINUTE) return { ok: false, limit: 'minute' }
  return {
    ok: true,
    next: { day, dayCount: dayCount + 1, minuteStart: sameMinute ? usage.minuteStart : now, minuteCount: minuteCount + 1 },
  }
}

export class ReadLimitError extends Error {
  constructor(readonly limit: ReadLimit) {
    super(`ingredient reading limit: ${limit}`)
  }
}
