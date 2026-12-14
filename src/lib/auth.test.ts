import { describe, expect, test } from 'vitest'
import {
  CODE_FREE_ATTEMPTS,
  INVITE_TTL_MS,
  codeAttemptWaitMs,
  codeWaitMessage,
  formatInviteCode,
  inviteCodeFromToken,
  normalizeInviteCode,
  pickInviteCode,
  recordCodeFailure,
  INVITE_UNUSABLE,
  SESSION_TOUCH_INTERVAL_MS,
  clearedSessionCookie,
  guessDeviceName,
  hashToken,
  isInviteUsable,
  isToken,
  newToken,
  parseJoinInput,
  sessionCookie,
  shouldTouchSession,
} from './auth'

describe('token', () => {
  test('32バイトの乱数を URL に置ける形にする', () => {
    const token = newToken()
    expect(token).toMatch(/^[\w-]{43}$/)
    expect(isToken(token)).toBe(true)
    expect(newToken()).not.toBe(token)
  })

  test('同じバイト列なら同じ token', () => {
    const bytes = new Uint8Array(32).fill(255)
    expect(newToken(bytes)).toBe('_'.repeat(42) + '8')
  })

  test('短い乱数は使わない', () => {
    expect(() => newToken(new Uint8Array(16))).toThrow()
  })

  test('形の違う値は token として扱わない', () => {
    expect(isToken('abc')).toBe(false)
    expect(isToken(`${'a'.repeat(42)}=`)).toBe(false)
    expect(isToken(undefined)).toBe(false)
  })
})

describe('hashToken', () => {
  test('SHA-256 の16進', async () => {
    expect(await hashToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })

  test('違う token は違うハッシュ', async () => {
    expect(await hashToken(newToken())).not.toBe(await hashToken(newToken()))
  })
})

describe('isInviteUsable', () => {
  const now = 1_000_000
  test('期限内で未使用なら使える', () => {
    expect(isInviteUsable({ expiresAt: now + INVITE_TTL_MS, usedAt: null }, now)).toBe(true)
  })

  test('期限切れ・使用済み・存在しないは使えない', () => {
    expect(isInviteUsable({ expiresAt: now, usedAt: null }, now)).toBe(false)
    expect(isInviteUsable({ expiresAt: now + 1, usedAt: now - 1 }, now)).toBe(false)
    expect(isInviteUsable(undefined, now)).toBe(false)
  })
})

describe('shouldTouchSession', () => {
  test('前に書いてから1時間たつまでは書かない', () => {
    expect(shouldTouchSession(0, SESSION_TOUCH_INTERVAL_MS - 1)).toBe(false)
    expect(shouldTouchSession(0, SESSION_TOUCH_INTERVAL_MS)).toBe(true)
  })
})

describe('Cookie', () => {
  test('HttpOnly・SameSite=Lax・1年。https のときだけ Secure', () => {
    expect(sessionCookie('tok', { secure: false })).toBe(
      'sid=tok; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000',
    )
    expect(sessionCookie('tok', { secure: true })).toBe(
      'sid=tok; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000; Secure',
    )
  })

  test('消すときは空の値で Max-Age=0', () => {
    expect(clearedSessionCookie({ secure: true })).toBe(
      'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure',
    )
  })
})

describe('招待コード', () => {
  test('token から決まる、見間違えやすい字を使わない8文字', async () => {
    for (let i = 0; i < 50; i++) {
      const token = newToken()
      const code = await inviteCodeFromToken(token)
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/)
      expect(normalizeInviteCode(code)).toBe(code)
      expect(await inviteCodeFromToken(token)).toBe(code)
    }
  })

  test('偏りが出るバイトは飛ばし、足りなければ null', () => {
    // 248 以上は飛ばす。0 は A、30 は 9、31 は A に戻る
    expect(pickInviteCode(new Uint8Array([255, 248, 0, 30, 31, 0, 0, 0, 0, 0]))).toBe('A9AAAAAA')
    expect(pickInviteCode(new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255, 255]))).toBeNull()
  })

  test('小文字・空白・ハイフンはそろえ、形の違う入力は null', () => {
    expect(normalizeInviteCode(' abcd-efgh ')).toBe('ABCDEFGH')
    expect(normalizeInviteCode('ABCD-EFG')).toBeNull()
    expect(normalizeInviteCode('ABCD-EFG0')).toBeNull()
    expect(normalizeInviteCode('ABCDEFGI')).toBeNull()
    expect(normalizeInviteCode(12345678)).toBeNull()
  })

  test('表示は4文字ずつに分ける', () => {
    expect(formatInviteCode('ABCDEFGH')).toBe('ABCD-EFGH')
  })
})

describe('コードの総当たり対策', () => {
  const now = 10_000_000_000

  test('5回失敗するまでは待たせない', () => {
    expect(codeAttemptWaitMs(undefined, now)).toBe(0)
    expect(codeAttemptWaitMs({ failures: CODE_FREE_ATTEMPTS - 1, lastFailedAt: now }, now)).toBe(0)
  })

  test('5回目の失敗から30秒、そのあとは倍ずつ、最大1時間待たせる', () => {
    expect(codeAttemptWaitMs({ failures: 5, lastFailedAt: now }, now)).toBe(30_000)
    expect(codeAttemptWaitMs({ failures: 6, lastFailedAt: now }, now)).toBe(60_000)
    expect(codeAttemptWaitMs({ failures: 5, lastFailedAt: now }, now + 20_000)).toBe(10_000)
    expect(codeAttemptWaitMs({ failures: 5, lastFailedAt: now }, now + 30_000)).toBe(0)
    expect(codeAttemptWaitMs({ failures: 40, lastFailedAt: now }, now)).toBe(60 * 60 * 1000)
  })

  test('失敗を数え、最後の失敗から24時間たてば数え直す', () => {
    expect(recordCodeFailure(undefined, now)).toEqual({ failures: 1, lastFailedAt: now })
    expect(recordCodeFailure({ failures: 3, lastFailedAt: now }, now + 1)).toEqual({
      failures: 4,
      lastFailedAt: now + 1,
    })
    const dayLater = now + 24 * 60 * 60 * 1000
    expect(recordCodeFailure({ failures: 9, lastFailedAt: now }, dayLater)).toEqual({
      failures: 1,
      lastFailedAt: dayLater,
    })
    expect(codeAttemptWaitMs({ failures: 9, lastFailedAt: now }, dayLater)).toBe(0)
  })

  test('待ち時間は秒か分で伝える', () => {
    expect(codeWaitMessage(29_001)).toContain('30秒')
    expect(codeWaitMessage(61_000)).toContain('2分')
  })
})

describe('parseJoinInput', () => {
  const token = newToken(new Uint8Array(32))

  test('今いるメンバーとして入る', () => {
    expect(parseJoinInput({ token, memberId: 'm1', deviceName: ' iPhone ' })).toEqual({
      ok: true,
      value: { invite: { token }, as: { kind: 'member', memberId: 'm1' }, deviceName: 'iPhone' },
    })
  })

  test('新しい人として入る。端末名は空なら null', () => {
    expect(parseJoinInput({ token, newMemberName: ' ゲスト ', deviceName: '' })).toEqual({
      ok: true,
      value: { invite: { token }, as: { kind: 'new', name: 'ゲスト' }, deviceName: null },
    })
  })

  test('リンクの代わりにコードで入る', () => {
    expect(parseJoinInput({ code: 'abcd-efgh', memberId: 'm1' })).toEqual({
      ok: true,
      value: { invite: { code: 'ABCDEFGH' }, as: { kind: 'member', memberId: 'm1' }, deviceName: null },
    })
  })

  test('token の形が違えば招待が使えないのと同じ答え', () => {
    expect(parseJoinInput({ token: 'x', memberId: 'm1' })).toEqual({
      ok: false,
      error: INVITE_UNUSABLE,
    })
  })

  test('新しい人の名前が空なら弾く', () => {
    expect(parseJoinInput({ token, newMemberName: ' ' }).ok).toBe(false)
  })
})

test('guessDeviceName は端末の種類だけを読む', () => {
  expect(guessDeviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone')
  expect(guessDeviceName('Mozilla/5.0 (Linux; Android 15)')).toBe('Android')
  expect(guessDeviceName('curl/8.7.1')).toBe('')
})
