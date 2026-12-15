import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { READS_PER_DAY, READS_PER_MINUTE, type ReadUsage, jstDay, takeRead } from './read-quota'

const at = (iso: string) => Date.parse(iso)
const take = (usage: ReadUsage | undefined, now: number) => {
  const result = takeRead(usage, now)
  if (!result.ok) throw new Error(`limited: ${result.limit}`)
  return result.next
}
const takeTimes = (times: number[]) => times.reduce<ReadUsage | undefined>((usage, now) => take(usage, now), undefined)

describe('振る舞い(B)', () => {
  test('B-001: 家ごとに、AI で材料を読むのは1分に10回まで', () => {
    const start = at('2026-12-16T03:00:00Z')
    const usage = takeTimes(Array.from({ length: READS_PER_MINUTE }, (_, i) => start + i * 1000))
    expect(READS_PER_MINUTE).toBe(10)
    expect(takeRead(usage, start + 59_999)).toEqual({ ok: false, limit: 'minute' })
  })

  test('B-002: 1分の数え始めから60秒たつと、また10回読める', () => {
    const start = at('2026-12-16T03:00:00Z')
    const usage = takeTimes(Array.from({ length: READS_PER_MINUTE }, (_, i) => start + i * 1000))
    expect(takeRead(usage, start + 60_000)).toEqual({
      ok: true,
      next: { day: '2026-12-16', dayCount: READS_PER_MINUTE + 1, minuteStart: start + 60_000, minuteCount: 1 },
    })
  })

  test('B-003: 家ごとに、AI で材料を読むのは1日(日本時間)に100回まで', () => {
    const usage: ReadUsage = { day: '2026-12-16', dayCount: READS_PER_DAY - 1, minuteStart: 0, minuteCount: 0 }
    const now = at('2026-12-16T03:00:00Z')
    const last = take(usage, now)
    expect(READS_PER_DAY).toBe(100)
    expect(last.dayCount).toBe(READS_PER_DAY)
    expect(takeRead(last, now + 60_000)).toEqual({ ok: false, limit: 'day' })
  })

  test('B-004: 日本時間の0時(UTC の15時)に1日の回数が戻る', () => {
    const usage: ReadUsage = { day: '2026-12-16', dayCount: READS_PER_DAY, minuteStart: 0, minuteCount: 0 }
    expect(takeRead(usage, at('2026-12-16T14:59:59Z'))).toEqual({ ok: false, limit: 'day' })
    expect(takeRead(usage, at('2026-12-16T15:00:00Z'))).toEqual({
      ok: true,
      next: { day: '2026-12-17', dayCount: 1, minuteStart: at('2026-12-16T15:00:00Z'), minuteCount: 1 },
    })
    expect(jstDay(at('2026-12-16T14:59:59Z'))).toBe('2026-12-16')
  })

  test('B-005: 1日の上限と1分の上限の両方に当たっていたら、1日の上限を知らせる(待っても読めないので)', () => {
    const now = at('2026-12-16T03:00:00Z')
    const usage: ReadUsage = { day: '2026-12-16', dayCount: READS_PER_DAY, minuteStart: now, minuteCount: READS_PER_MINUTE }
    expect(takeRead(usage, now + 1000)).toEqual({ ok: false, limit: 'day' })
  })

  test('B-006: 初めて読むときは、1日も1分も1回目から数える', () => {
    const now = at('2026-12-16T03:00:00Z')
    expect(takeRead(undefined, now)).toEqual({
      ok: true,
      next: { day: '2026-12-16', dayCount: 1, minuteStart: now, minuteCount: 1 },
    })
  })
})

const run = { seed: 20261216, numRuns: 300 }

describe('プロパティ(P)', () => {
  test('P-001: どんな間隔で読もうとしても、日本時間の1日で100回、どの60秒をとっても20回(前の枠の終わりと次の枠の始めで10回ずつ)を超えて読めない', () => {
    const start = at('2026-12-16T00:00:00Z')
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 30 * 60_000 }), { maxLength: 300 }), (gaps) => {
        let usage: ReadUsage | undefined
        let now = start
        const taken: number[] = []
        for (const gap of gaps) {
          now += gap
          const result = takeRead(usage, now)
          if (!result.ok) continue
          usage = result.next
          taken.push(now)
        }
        const perDay = new Map<string, number>()
        for (const t of taken) perDay.set(jstDay(t), (perDay.get(jstDay(t)) ?? 0) + 1)
        for (const count of perDay.values()) expect(count).toBeLessThanOrEqual(READS_PER_DAY)
        for (const t of taken) expect(taken.filter((u) => u >= t && u < t + 60_000).length).toBeLessThanOrEqual(READS_PER_MINUTE * 2)
      }),
      run,
    )
  })

  test('P-002: 1分の上限に当たったら、その1分の枠が終わるまでは何秒あとでも断る', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 59_999 }), (later) => {
        const now = at('2026-12-16T03:00:00Z')
        const usage: ReadUsage = { day: '2026-12-16', dayCount: 50, minuteStart: now, minuteCount: READS_PER_MINUTE }
        const result = takeRead(usage, now + later)
        expect(result).toEqual({ ok: false, limit: 'minute' })
      }),
      run,
    )
  })
})
