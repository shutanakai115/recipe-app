import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  DEFAULT_TAGS,
  LIKED_TAG_NAMES,
  TAG_KINDS,
  TAG_NAME_MAX,
  type TagKind,
  canDeleteTag,
  groupByKind,
  orderTags,
  parseTagInput,
} from './tags'

const tag = (kind: TagKind, name: string, createdAt: number) => ({ kind, name, createdAt })
const names = (tags: { name: string }[]) => tags.map((t) => t.name)

describe('振る舞い(B)', () => {
  test('B-001: 反応と品目のタグは自分で足せて、自分で足したタグは消せる', () => {
    expect(parseTagInput({ kind: 'reaction', name: 'ちょっと辛い' })).toEqual({ ok: true, value: { kind: 'reaction', name: 'ちょっと辛い' } })
    expect(parseTagInput({ kind: 'course', name: '麺' })).toEqual({ ok: true, value: { kind: 'course', name: '麺' } })
    expect(canDeleteTag({ kind: 'reaction', name: 'ちょっと辛い' })).toBe(true)
    expect(canDeleteTag({ kind: 'course', name: '麺' })).toBe(true)
  })

  test('B-002: タグは品目と反応の2種類。時間はタグではない', () => {
    expect(TAG_KINDS).toEqual(['course', 'reaction'])
    expect(parseTagInput({ kind: 'meal', name: 'お弁当' })).toMatchObject({ ok: false })
  })

  test('B-003: 最初からあるタグは消せない', () => {
    expect(DEFAULT_TAGS.reaction.every((name) => !canDeleteTag({ kind: 'reaction', name }))).toBe(true)
    expect(DEFAULT_TAGS.course.every((name) => !canDeleteTag({ kind: 'course', name }))).toBe(true)
  })

  test('B-004: 最初からある反応は 最高・リピあり・苦手・失敗・リベンジ・レンジでラクチン・soso、品目は 主食・主菜・副菜・汁物・デザート', () => {
    expect(DEFAULT_TAGS.reaction).toEqual(['最高', 'リピあり', '苦手', '失敗', 'リベンジ', 'レンジでラクチン', 'soso'])
    expect(DEFAULT_TAGS.course).toEqual(['主食', '主菜', '副菜', '汁物', 'デザート'])
  })

  test('B-005: 「好評」に数えるのは、リピありと最高', () => {
    expect([...LIKED_TAG_NAMES].sort()).toEqual(['リピあり', '最高'].sort())
  })

  test('B-006: 自分で足すタグの名前は19文字まで(iPhone SE で1行に収まる)', () => {
    expect(TAG_NAME_MAX).toBe(19)
    expect(parseTagInput({ kind: 'course', name: 'あ'.repeat(19) })).toMatchObject({ ok: true })
    expect(parseTagInput({ kind: 'course', name: 'あ'.repeat(20) })).toMatchObject({ ok: false })
  })

  test('B-007: タグは品目を先に、反応を後に並べる', () => {
    expect(names(orderTags([tag('reaction', '最高', 1), tag('course', '主菜', 2)]))).toEqual(['主菜', '最高'])
  })

  test('B-008: 同じ種類の中では、最初からあるタグが決まった順で前に並び、作った時刻には左右されない', () => {
    const tags = [tag('course', 'デザート', 1), tag('course', '主菜', 3), tag('course', '主食', 2)]
    expect(names(orderTags(tags))).toEqual(['主食', '主菜', 'デザート'])
  })

  test('B-009: 自分で足したタグは、最初からあるタグの後ろに、足した順で並ぶ', () => {
    const tags = [tag('reaction', 'しょっぱい', 300), tag('reaction', 'soso', 999), tag('reaction', 'ちょっと辛い', 200), tag('reaction', '最高', 1000)]
    expect(names(orderTags(tags))).toEqual(['最高', 'soso', 'ちょっと辛い', 'しょっぱい'])
  })

  test('B-010: 種類ごとにまとめるときは、品目を先にして、同じ種類の中の順は変えない', () => {
    const frequent = [
      { kind: 'reaction' as const, name: 'リピあり' },
      { kind: 'course' as const, name: '副菜' },
      { kind: 'reaction' as const, name: '最高' },
      { kind: 'course' as const, name: '主菜' },
    ]
    expect(names(groupByKind(frequent))).toEqual(['副菜', '主菜', 'リピあり', '最高'])
  })
})

describe('性質(P)', () => {
  const kind = fc.constantFrom<TagKind>(...TAG_KINDS)
  const anyTag = fc.oneof(
    kind.chain((k) => fc.record({ kind: fc.constant(k), name: fc.constantFrom(...DEFAULT_TAGS[k]), createdAt: fc.nat() })),
    fc.record({ kind, name: fc.string({ minLength: 1 }).map((s) => `足した:${s}`), createdAt: fc.nat() }),
  )
  const isDefault = (t: { kind: TagKind; name: string }) => DEFAULT_TAGS[t.kind].includes(t.name)

  test('P-001: 受け取った順に関わらず並びは1つに決まり、種類ごとに最初からあるタグが足したタグより前に来る', () => {
    fc.assert(
      fc.property(
        fc
          .uniqueArray(anyTag, { selector: (t) => `${t.kind}|${t.name}`, maxLength: 12 })
          .filter((tags) => new Set(tags.map((t) => t.createdAt)).size === tags.length)
          .chain((tags) => fc.tuple(fc.constant(tags), fc.shuffledSubarray(tags, { minLength: tags.length }))),
        ([tags, shuffled]) => {
          const ordered = orderTags(tags)
          expect(orderTags(shuffled)).toEqual(ordered)
          expect(ordered.length).toBe(tags.length)
          for (const k of TAG_KINDS) {
            const ofKind = ordered.filter((t) => t.kind === k)
            const firstCustom = ofKind.findIndex((t) => !isDefault(t))
            if (firstCustom !== -1) expect(ofKind.slice(firstCustom).some(isDefault)).toBe(false)
          }
        },
      ),
      { seed: 1216, numRuns: 200 },
    )
  })
})
