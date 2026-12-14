import { describe, expect, test } from 'vitest'
import {
  MAX_MEMBERS,
  canArchiveMember,
  canRenameMember,
  canRestoreMember,
  canRevokeSession,
  isOwner,
  parseMemberName,
} from './members'

const owner = { memberId: 'a', ownerId: 'a' }
const other = { memberId: 'b', ownerId: 'a' }

describe('家の持ち主', () => {
  test('持ち主の id と同じ人だけが持ち主。持ち主の決まっていない家では誰も持ち主でない', () => {
    expect(isOwner(owner)).toBe(true)
    expect(isOwner(other)).toBe(false)
    expect(isOwner({ memberId: 'a', ownerId: null })).toBe(false)
  })
})

describe('メンバーを外す', () => {
  test('持ち主はほかの人を外せる', () => {
    expect(canArchiveMember(owner, 'b', 2)).toEqual({ ok: true })
  })

  test('持ち主でない人は外せない(403)', () => {
    expect(canArchiveMember(other, 'c', 3)).toMatchObject({ ok: false, status: 403 })
  })

  test('持ち主自身は外せない', () => {
    expect(canArchiveMember(owner, 'a', 3)).toEqual({ ok: false, status: 409, error: '持ち主は外せません' })
  })

  test('最後の1人は外せない', () => {
    expect(canArchiveMember(owner, 'b', 1)).toEqual({ ok: false, status: 409, error: '最後の1人は外せません' })
  })
})

describe('外したメンバーを戻す', () => {
  test('持ち主だけが、8人に満たないときに戻せる', () => {
    expect(canRestoreMember(owner, MAX_MEMBERS - 1)).toEqual({ ok: true })
    expect(canRestoreMember(owner, MAX_MEMBERS)).toMatchObject({ ok: false, status: 409 })
    expect(canRestoreMember(other, 1)).toMatchObject({ ok: false, status: 403 })
  })
})

describe('名前を直す', () => {
  test('自分の名前だけ直せる。持ち主もほかの人の名前は直せない', () => {
    expect(canRenameMember(other, 'b')).toEqual({ ok: true })
    expect(canRenameMember(other, 'a')).toMatchObject({ ok: false, status: 403 })
    expect(canRenameMember(owner, 'b')).toMatchObject({ ok: false, status: 403 })
  })
})

describe('端末のログアウト', () => {
  test('自分の端末は誰でも、ほかの端末は持ち主だけ', () => {
    expect(canRevokeSession(other, true)).toEqual({ ok: true })
    expect(canRevokeSession(other, false)).toMatchObject({ ok: false, status: 403 })
    expect(canRevokeSession(owner, false)).toEqual({ ok: true })
  })
})

describe('parseMemberName', () => {
  test('前後の空白を除いて1〜20文字', () => {
    expect(parseMemberName(' わたし ')).toEqual({ ok: true, value: 'わたし' })
    expect(parseMemberName('  ').ok).toBe(false)
    expect(parseMemberName('あ'.repeat(21)).ok).toBe(false)
    expect(parseMemberName(3).ok).toBe(false)
  })
})
