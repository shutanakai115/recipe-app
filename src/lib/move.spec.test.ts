import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import type { JoinAs } from './auth'
import { MOVE, forwardOnOpen, joinAsFor, moveBlocker, moveHandoff, movedUrl, sessionEndedByJoin } from './move'

const OLD = 'https://jisui-log.uwagoto.workers.dev'
const NEW = 'https://cooking.uwagoto.com'

const IPHONE_HOME_SCREEN =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const IPAD_HOME_SCREEN =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const moveInvite = { memberId: 'm1', createdBySessionId: 's-old' }
const plainInvite = { memberId: null, createdBySessionId: 's-host' }

describe('振る舞い(B)', () => {
  test('B-001: 古いアドレスで開いたページは、新しいアドレス(cooking.uwagoto.com)の同じページとクエリに移る', () => {
    expect(movedUrl(`${OLD}/shopping?day=2026-12-30`, MOVE)).toBe(`${NEW}/shopping?day=2026-12-30`)
    expect(movedUrl(`${OLD}/`, MOVE)).toBe(`${NEW}/`)
  })

  test('B-002: 新しいアドレスと手元の画面には、移る先が無い(引っ越しの帯も出ない)', () => {
    expect(movedUrl(`${NEW}/shopping`, MOVE)).toBeNull()
    expect(movedUrl('http://localhost:3210/', MOVE)).toBeNull()
  })

  test('B-003: 古いアドレスでログアウトしているときは、開いたページのまま新しいアドレスへ送る', () => {
    expect(forwardOnOpen(`${OLD}/dishes?q=カレー`, true, MOVE)).toBe(`${NEW}/dishes?q=${encodeURIComponent('カレー')}`)
  })

  test('B-004: 古いアドレスの招待リンクは、ログインしていても、新しいアドレスの同じ招待へ送る', () => {
    expect(forwardOnOpen(`${OLD}/join?t=abc`, false, MOVE)).toBe(`${NEW}/join?t=abc`)
  })

  test('B-005: 古いアドレスでログインしているあいだは、招待以外のページはそのまま開く(帯から移る)', () => {
    expect(forwardOnOpen(`${OLD}/`, false, MOVE)).toBeNull()
  })

  test('B-006: 新しいアドレスでは、ログアウトしていても招待でも、ほかへ送らない', () => {
    expect(forwardOnOpen(`${NEW}/`, true, MOVE)).toBeNull()
    expect(forwardOnOpen(`${NEW}/join?t=abc`, true, MOVE)).toBeNull()
  })

  test('B-007: 送れていない買い物の印があるうちは、移らずに理由を出す', () => {
    expect(moveBlocker({ unsentMarks: true, newDishDraft: false })).toContain('買い物の印')
    expect(moveBlocker({ unsentMarks: true, newDishDraft: true })).toContain('買い物の印')
  })

  test('B-008: 書きかけの料理があるうちは、移らずに「登録するかクリアしてから」と出す', () => {
    expect(moveBlocker({ unsentMarks: false, newDishDraft: true })).toContain('書きかけの料理があります')
  })

  test('B-009: 送れていない印も書きかけの料理も無ければ、移れる', () => {
    expect(moveBlocker({ unsentMarks: false, newDishDraft: false })).toBeNull()
  })

  test('B-010: 引っ越しの招待では、何を選んで送っても、招待を作った人として入る', () => {
    const asMover: JoinAs = { kind: 'member', memberId: 'm1' }
    expect(joinAsFor(moveInvite, { kind: 'member', memberId: 'm2' })).toEqual(asMover)
    expect(joinAsFor(moveInvite, { kind: 'new', name: '新しい人' })).toEqual(asMover)
  })

  test('B-011: ふつうの招待では、選んだメンバーか新しい人として入る', () => {
    expect(joinAsFor(plainInvite, { kind: 'member', memberId: 'm2' })).toEqual({ kind: 'member', memberId: 'm2' })
    expect(joinAsFor(plainInvite, { kind: 'new', name: '新しい人' })).toEqual({ kind: 'new', name: '新しい人' })
  })

  test('B-012: 引っ越しの招待で入ると、その招待を作った古い端末はログアウトする', () => {
    expect(sessionEndedByJoin(moveInvite)).toBe('s-old')
  })

  test('B-013: ふつうの招待で入っても、招待を作った端末はログインしたまま', () => {
    expect(sessionEndedByJoin(plainInvite)).toBeNull()
  })

  test('B-014: iPhone・iPad のホーム画面のアイコンからは、リンクで開かずに引っ越しのコードを出す', () => {
    expect(moveHandoff(IPHONE_HOME_SCREEN, true, 5)).toBe('code')
    expect(moveHandoff(IPAD_HOME_SCREEN, true, 5)).toBe('code')
  })

  test('B-015: Android・パソコンのアプリや、iPhone の Safari では、リンクで新しいアドレスを開く', () => {
    expect(moveHandoff(ANDROID, true, 5)).toBe('link')
    expect(moveHandoff(MAC_CHROME, true, 0)).toBe('link')
    expect(moveHandoff(IPHONE_SAFARI, false, 5)).toBe('link')
    expect(moveHandoff(ANDROID, false, 5)).toBe('link')
  })
})

const run = { seed: 20261230, numRuns: 300 }

describe('プロパティ(P)', () => {
  test('P-001: 古いアドレスのどのページとクエリも、新しいアドレスの同じページとクエリに移り、移った先からはもう移らない', () => {
    fc.assert(
      fc.property(fc.webPath(), fc.webQueryParameters(), (path, query) => {
        const from = new URL(`${OLD}${path}?${query}`)
        const moved = movedUrl(from.href, MOVE)!
        const to = new URL(moved)
        expect(to.origin).toBe(NEW)
        expect(to.pathname + to.search).toBe(from.pathname + from.search)
        expect(movedUrl(moved, MOVE)).toBeNull()
      }),
      run,
    )
  })
})
