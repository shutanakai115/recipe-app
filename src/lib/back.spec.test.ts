import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { appEntryDepth, canGoBack } from './back'

describe('振る舞い(B)', () => {
  test('B-001: アプリの中で移ってきたページの「戻る」は、来たページに戻る', () => {
    expect(canGoBack(3, 1)).toBe(true)
  })

  test('B-002: 共有されたリンクを直接開いたときのように、前のページがアプリの中に無ければ料理一覧に戻る', () => {
    expect(canGoBack(1, 1)).toBe(false)
    expect(appEntryDepth(null, 4)).toBe(4)
  })

  test('B-003: 再読み込みしても、このタブでアプリを開いたところを入口として覚えている', () => {
    expect(appEntryDepth(1, 3)).toBe(1)
    expect(canGoBack(3, appEntryDepth(1, 3))).toBe(true)
  })

  test('B-004: 覚えている入口より手前で開き直したら、そこを新しい入口にする', () => {
    expect(appEntryDepth(5, 2)).toBe(2)
    expect(appEntryDepth(Number.NaN, 2)).toBe(2)
  })
})

describe('プロパティ(P)', () => {
  test('P-001: 入口のページからは戻らない(戻る先は入口より奥のページだけ)', () => {
    fc.assert(
      fc.property(fc.option(fc.integer({ min: 0, max: 50 }), { nil: null }), fc.integer({ min: 0, max: 50 }), (saved, now) => {
        expect(canGoBack(now, appEntryDepth(saved, now))).toBe(saved !== null && saved < now)
      }),
      { seed: 20261216, numRuns: 300 },
    )
  })
})
