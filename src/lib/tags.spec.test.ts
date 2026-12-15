import { describe, expect, test } from 'vitest'
import { DEFAULT_TAGS, LIKED_TAG_NAMES, TAG_NAME_MAX, canAddTags, canDeleteTag, parseTagInput } from './tags'

describe('振る舞い(B)', () => {
  test('B-001: 時間のタグは朝食・昼食・間食・夕食・夜食の5つで、この順に並ぶ', () => {
    expect(DEFAULT_TAGS.meal).toEqual(['朝食', '昼食', '間食', '夕食', '夜食'])
  })

  test('B-002: 時間のタグは足すことも消すこともできない', () => {
    expect(canAddTags('meal')).toBe(false)
    expect(parseTagInput({ kind: 'meal', name: 'お弁当' })).toMatchObject({ ok: false })
    expect(DEFAULT_TAGS.meal.every((name) => !canDeleteTag({ kind: 'meal', name }))).toBe(true)
    // 前の版で足した時間のタグも消せない
    expect(canDeleteTag({ kind: 'meal', name: 'お弁当' })).toBe(false)
  })

  test('B-003: 反応と品目のタグは自分で足せて、自分で足したタグは消せる', () => {
    expect(canAddTags('reaction')).toBe(true)
    expect(canAddTags('course')).toBe(true)
    expect(parseTagInput({ kind: 'reaction', name: 'ちょっと辛い' })).toEqual({ ok: true, value: { kind: 'reaction', name: 'ちょっと辛い' } })
    expect(canDeleteTag({ kind: 'reaction', name: 'ちょっと辛い' })).toBe(true)
    expect(canDeleteTag({ kind: 'course', name: '麺' })).toBe(true)
  })

  test('B-004: 最初からあるタグは消せない', () => {
    expect(DEFAULT_TAGS.reaction.every((name) => !canDeleteTag({ kind: 'reaction', name }))).toBe(true)
    expect(DEFAULT_TAGS.course.every((name) => !canDeleteTag({ kind: 'course', name }))).toBe(true)
  })

  test('B-005: 最初からある反応は 最高・リピあり・苦手・失敗・リベンジ・レンジでラクチン・soso、品目は 主食・主菜・副菜・汁物・デザート', () => {
    expect(DEFAULT_TAGS.reaction).toEqual(['最高', 'リピあり', '苦手', '失敗', 'リベンジ', 'レンジでラクチン', 'soso'])
    expect(DEFAULT_TAGS.course).toEqual(['主食', '主菜', '副菜', '汁物', 'デザート'])
  })

  test('B-006: 「好評」に数えるのは、リピありと最高', () => {
    expect([...LIKED_TAG_NAMES].sort()).toEqual(['リピあり', '最高'].sort())
  })

  test('B-007: 自分で足すタグの名前は19文字まで(iPhone SE で1行に収まる)', () => {
    expect(TAG_NAME_MAX).toBe(19)
    expect(parseTagInput({ kind: 'course', name: 'あ'.repeat(19) })).toMatchObject({ ok: true })
    expect(parseTagInput({ kind: 'course', name: 'あ'.repeat(20) })).toMatchObject({ ok: false })
  })
})
