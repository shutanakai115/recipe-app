import { describe, expect, test } from 'vitest'
import { TAG_KIND_LABELS, parseTagIds, parseTagInput } from './tags'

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
    expect(parseTagInput({ kind: 'course', name: 'x'.repeat(21) }).ok).toBe(false)
  })
})

test('タグの id の並びは重ねず、省けば空', () => {
  expect(parseTagIds(['a', 'a', '', 1, 'b'])).toEqual({ ok: true, value: ['a', 'b'] })
  expect(parseTagIds(undefined)).toEqual({ ok: true, value: [] })
  expect(parseTagIds('a').ok).toBe(false)
})

test('タグの種類の表示名', () => {
  expect(TAG_KIND_LABELS).toEqual({ reaction: '反応', course: '品目', meal: '時間' })
})

test('名前が文字でなければ、名前を入れるよう断る', () => {
  expect(parseTagInput({ kind: 'course', name: 123 })).toEqual({ ok: false, error: 'タグの名前を入れてください' })
})

test('一度に付けられるタグは30個まで。同じタグを重ねて送っても1つに数える', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i}`)
  expect(parseTagIds(ids(30))).toMatchObject({ ok: true })
  expect(parseTagIds(ids(31))).toEqual({ ok: false, error: 'タグが多すぎます' })
  expect(parseTagIds([...ids(30), 't0'])).toMatchObject({ ok: true })
})
