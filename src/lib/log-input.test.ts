import { describe, expect, test } from 'vitest'
import { parseReaction, parseReferenceUrl } from './log-input'

describe('記録への自分の反応', () => {
  test('タグは重ねず、コメントは前後の空白を除く。どちらも空でもよい', () => {
    expect(parseReaction({ tagIds: ['a', 'b', 'a', 3], comment: '  また作る ' })).toEqual({
      ok: true,
      value: { tagIds: ['a', 'b'], comment: 'また作る' },
    })
    expect(parseReaction({})).toEqual({ ok: true, value: { tagIds: [], comment: null } })
  })

  test('形が違う・長すぎるものは通さない', () => {
    expect(parseReaction({ tagIds: 'a' }).ok).toBe(false)
    expect(parseReaction({ comment: 'x'.repeat(501) }).ok).toBe(false)
    expect(parseReaction(null).ok).toBe(false)
  })
})

describe('parseReferenceUrl', () => {
  test('http(s) 以外のリンクは弾き、空なら null', () => {
    expect(parseReferenceUrl('javascript:alert(1)').ok).toBe(false)
    expect(parseReferenceUrl('')).toEqual({ ok: true, value: null })
    expect(parseReferenceUrl('https://youtu.be/abc?si=x')).toEqual({ ok: true, value: 'https://youtu.be/abc' })
  })
})
