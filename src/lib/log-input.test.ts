import { describe, expect, test } from 'vitest'
import { validateLogInput } from './log-input'

const base = {
  cookedOn: '2026-12-14',
  name: ' 麻婆豆腐 ',
  referenceUrl: 'https://youtu.be/abc?si=x',
  ingredients: ['豆腐', ' 豆腐 ', ''],
  comment: '  ',
  ratings: [{ memberId: 'm1', rating: 5 }],
  cooks: ['m1', 'm2', 'm1', 3],
}

describe('validateLogInput', () => {
  test('整えた値を返す', () => {
    expect(validateLogInput(base)).toEqual({
      ok: true,
      value: {
        cookedOn: '2026-12-14',
        name: '麻婆豆腐',
        referenceUrl: 'https://youtu.be/abc',
        ingredients: ['豆腐'],
        comment: null,
        ratings: [{ memberId: 'm1', rating: 5 }],
        cooks: ['m1', 'm2'],
        planId: null,
      },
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

  test('http(s) 以外のリンクは弾く', () => {
    expect(validateLogInput({ ...base, referenceUrl: 'javascript:alert(1)' }).ok).toBe(false)
  })

  test('リンクが空なら null', () => {
    const result = validateLogInput({ ...base, referenceUrl: '' })
    expect(result.ok && result.value.referenceUrl).toBeNull()
  })

  test('日付と料理名は必須', () => {
    expect(validateLogInput({ ...base, cookedOn: '2026-13-01' }).ok).toBe(false)
    expect(validateLogInput({ ...base, name: ' ' }).ok).toBe(false)
  })
})
