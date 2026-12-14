import { describe, expect, test } from 'vitest'
import {
  MAX_MEMBERS,
  checkCanAddMember,
  checkCanArchiveMember,
  parseMemberName,
} from './members'

describe('メンバーの人数', () => {
  test('8人までは足せて、9人目は弾く', () => {
    expect(MAX_MEMBERS).toBe(8)
    expect(checkCanAddMember(0).ok).toBe(true)
    expect(checkCanAddMember(7).ok).toBe(true)
    expect(checkCanAddMember(8)).toEqual({ ok: false, error: 'メンバーは8人までです' })
  })

  test('2人以上なら外せて、最後の1人は外せない', () => {
    expect(checkCanArchiveMember(2).ok).toBe(true)
    expect(checkCanArchiveMember(8).ok).toBe(true)
    expect(checkCanArchiveMember(1)).toEqual({ ok: false, error: '最後の1人は外せません' })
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
