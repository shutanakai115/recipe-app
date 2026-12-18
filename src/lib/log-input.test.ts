import { describe, expect, test } from 'vitest'
import { parseReferenceUrl } from './log-input'

describe('parseReferenceUrl', () => {
  test('http(s) 以外のリンクは弾き、空なら null', () => {
    expect(parseReferenceUrl('javascript:alert(1)').ok).toBe(false)
    expect(parseReferenceUrl('')).toEqual({ ok: true, value: null })
    expect(parseReferenceUrl('https://youtu.be/abc?si=x')).toEqual({ ok: true, value: 'https://youtu.be/abc' })
  })
})
