import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { COMMENT_MAX, STALE_APP, parseReaction, pickRating, reactionTagIds, splitReaction } from './reactions'

const tags = [
  { id: 'best', kind: 'rating' as const },
  { id: 'repeat', kind: 'rating' as const },
  { id: 'failed', kind: 'memo' as const },
  { id: 'retry', kind: 'memo' as const },
  { id: 'main', kind: 'course' as const },
]

describe('振る舞い(B)', () => {
  test('B-001: 1回の記録に付けられる自分の評価は1つ。選び直すと前の評価が外れる', () => {
    expect(pickRating('best', 'repeat')).toBe('repeat')
    expect(pickRating(null, 'best')).toBe('best')
  })

  test('B-002: 選んでいる評価をもう一度押すと、評価なしに戻る', () => {
    expect(pickRating('best', 'best')).toBeNull()
  })

  test('B-003: 評価を2つ送ることはできない', () => {
    expect(parseReaction({ ratingTagId: ['best', 'repeat'] })).toEqual({ ok: false, error: '評価が読めませんでした' })
    expect(parseReaction({ ratingTagId: 2 })).toMatchObject({ ok: false })
  })

  test('B-004: メモはいくつでも付けられ、同じメモを重ねて送っても1つに数える', () => {
    expect(parseReaction({ ratingTagId: 'best', memoTagIds: ['failed', 'retry', 'failed'] })).toEqual({
      ok: true,
      value: { ratingTagId: 'best', memoTagIds: ['failed', 'retry'], comment: null },
    })
    expect(parseReaction({ memoTagIds: 'failed' })).toMatchObject({ ok: false })
  })

  test('B-005: 評価・メモ・コメントは、どれも空のまま送れる', () => {
    const empty = { ok: true, value: { ratingTagId: null, memoTagIds: [], comment: null } }
    expect(parseReaction({})).toEqual(empty)
    expect(parseReaction({ ratingTagId: null, memoTagIds: [], comment: '  ' })).toEqual(empty)
  })

  test('B-006: コメントは前後の空白を除いて500文字まで', () => {
    expect(COMMENT_MAX).toBe(500)
    expect(parseReaction({ comment: `  ${'あ'.repeat(500)} ` })).toMatchObject({ ok: true, value: { comment: 'あ'.repeat(500) } })
    expect(parseReaction({ comment: 'あ'.repeat(501) })).toEqual({ ok: false, error: 'コメントは500文字までです' })
  })

  test('B-007: 前に付けた評価とメモは、評価とメモに分けて選ばれた状態で開く', () => {
    expect(splitReaction(['retry', 'best', 'failed'], tags)).toEqual({ ratingTagId: 'best', memoTagIds: ['retry', 'failed'] })
    expect(splitReaction(['failed', 'gone'], tags)).toEqual({ ratingTagId: null, memoTagIds: ['failed'] })
  })

  test('B-008: 保存するのは、選んだ評価とメモのタグ', () => {
    expect(reactionTagIds({ ratingTagId: 'best', memoTagIds: ['failed', 'retry'] })).toEqual(['best', 'failed', 'retry'])
    expect(reactionTagIds({ ratingTagId: null, memoTagIds: ['failed'] })).toEqual(['failed'])
  })

  test('B-009: 形の読めない送信は「入力が読めませんでした」で断る', () => {
    for (const raw of [null, undefined, 'best', 1]) {
      expect(parseReaction(raw)).toEqual({ ok: false, error: '入力が読めませんでした' })
    }
  })

  test('B-010: 評価とメモを分ける前のアプリから送られた反応は、消さずに断り、読み込み直すよう伝える', () => {
    expect(parseReaction({ tagIds: ['best'], comment: 'おいしい' })).toEqual({ ok: false, error: STALE_APP })
    expect(parseReaction({ tagIds: [] })).toEqual({ ok: false, error: STALE_APP })
  })
})

const run = { seed: 20261219, numRuns: 300 }

describe('性質(P)', () => {
  test('P-001: どんな順で評価を押しても、選ばれている評価は無いか、最後に押した1つ', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom('best', 'repeat', 'soso', 'meh', 'dislike'), { maxLength: 20 }), (taps) => {
        const chosen = taps.reduce<string | null>(pickRating, null)
        expect(chosen === null || chosen === taps.at(-1)).toBe(true)
      }),
      run,
    )
  })

  test('P-002: 開き直して何も変えずに保存すると、評価もメモも元のまま', () => {
    fc.assert(
      fc.property(
        fc.option(fc.constantFrom('best', 'repeat'), { nil: null }),
        fc.uniqueArray(fc.constantFrom('failed', 'retry')),
        (ratingTagId, memoTagIds) => {
          const saved = reactionTagIds({ ratingTagId, memoTagIds })
          expect(splitReaction(saved, tags)).toEqual({ ratingTagId, memoTagIds })
        },
      ),
      run,
    )
  })
})
