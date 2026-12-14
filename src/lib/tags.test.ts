import { describe, expect, test } from 'vitest'
import { parseTagIds, parseTagInput } from './tags'

describe('タグを足す入力', () => {
  test('種類と名前(前後の空白を除き、続く空白は1つに)', () => {
    expect(parseTagInput({ kind: 'reaction', name: '  ちょっと  辛い ' })).toEqual({
      ok: true,
      value: { kind: 'reaction', name: 'ちょっと 辛い' },
    })
  })

  test('知らない種類・空の名前・長すぎる名前は通さない', () => {
    expect(parseTagInput({ kind: 'mood', name: 'x' }).ok).toBe(false)
    expect(parseTagInput({ kind: 'course', name: ' ' }).ok).toBe(false)
    expect(parseTagInput({ kind: 'meal', name: 'x'.repeat(21) }).ok).toBe(false)
  })
})

test('タグの id の並びは重ねず、省けば空', () => {
  expect(parseTagIds(['a', 'a', '', 1, 'b'])).toEqual({ ok: true, value: ['a', 'b'] })
  expect(parseTagIds(undefined)).toEqual({ ok: true, value: [] })
  expect(parseTagIds('a').ok).toBe(false)
})
