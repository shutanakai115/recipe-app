import { describe, expect, test } from 'vitest'
import { parseReferenceUrl, validateLogInput } from './log-input'

const base = {
  planId: 'p1',
  comment: '  ',
  ratings: [{ memberId: 'm1', rating: 5 }],
  cooks: ['m1', 'm2', 'm1', 3],
}

describe('validateLogInput', () => {
  test('整えた値を返す', () => {
    expect(validateLogInput(base)).toEqual({
      ok: true,
      value: { planId: 'p1', comment: null, ratings: [{ memberId: 'm1', rating: 5 }], cooks: ['m1', 'm2'] },
    })
  })

  test('作った人は0人でも保存する', () => {
    const result = validateLogInput({ ...base, cooks: [] })
    expect(result.ok && result.value.cooks).toEqual([])
    const missing = validateLogInput({ ...base, cooks: undefined })
    expect(missing.ok && missing.value.cooks).toEqual([])
  })

  test('★が1件も無ければ保存しない', () => {
    expect(validateLogInput({ ...base, ratings: [] })).toEqual({
      ok: false,
      error: '少なくとも1人の★を付けてください',
    })
  })

  test('★が範囲外なら弾く', () => {
    expect(validateLogInput({ ...base, ratings: [{ memberId: 'm1', rating: 6 }] }).ok).toBe(false)
  })

  test('予定の無い記録は通さない', () => {
    expect(validateLogInput({ ...base, planId: '' }).ok).toBe(false)
    expect(validateLogInput({ ...base, planId: undefined }).ok).toBe(false)
  })
})

describe('parseReferenceUrl', () => {
  test('http(s) 以外のリンクは弾き、空なら null', () => {
    expect(parseReferenceUrl('javascript:alert(1)').ok).toBe(false)
    expect(parseReferenceUrl('')).toEqual({ ok: true, value: null })
    expect(parseReferenceUrl('https://youtu.be/abc?si=x')).toEqual({ ok: true, value: 'https://youtu.be/abc' })
  })
})
