import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { skyBand } from './sky-band'

describe('振る舞い(B)', () => {
  test('B-001: 窓の空は、5時から10時台までは朝', () => {
    expect(skyBand(4)).not.toBe('morning')
    expect(skyBand(5)).toBe('morning')
    expect(skyBand(10)).toBe('morning')
  })

  test('B-002: 窓の空は、11時から15時台までは昼', () => {
    expect(skyBand(11)).toBe('day')
    expect(skyBand(15)).toBe('day')
  })

  test('B-003: 窓の空は、16時から18時台までは夕方', () => {
    expect(skyBand(16)).toBe('evening')
    expect(skyBand(18)).toBe('evening')
  })

  test('B-004: 窓の空は、19時から翌朝4時台までは夜', () => {
    expect(skyBand(19)).toBe('night')
    expect(skyBand(23)).toBe('night')
    expect(skyBand(0)).toBe('night')
    expect(skyBand(4)).toBe('night')
  })
})

const hour = fc.integer({ min: 0, max: 23 })
const run = { seed: 20261219, numRuns: 200 }

describe('プロパティ(P)', () => {
  test('P-001: 窓の空が変わるのは5時・11時・16時・19時ちょうどだけで、日付をまたいでも変わらない', () => {
    fc.assert(
      fc.property(hour, (h) => {
        const changed = skyBand(h) !== skyBand((h + 23) % 24)
        expect(changed).toBe([5, 11, 16, 19].includes(h))
      }),
      run,
    )
  })
})
