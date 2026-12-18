import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  DEFAULT_TAGS,
  TAG_KINDS,
  TAG_NAME_MAX,
  type TagKey,
  type TagKind,
  canAddTags,
  canDeleteTag,
  groupByKind,
  isDislikedTag,
  orderTags,
  parseTagInput,
  ratingScore,
} from './tags'

const keyOf = (kind: TagKind, name: string) => DEFAULT_TAGS[kind].find((t) => t.name === name)?.key ?? null
const tag = (kind: TagKind, name: string, createdAt: number) => ({ kind, name, key: keyOf(kind, name), createdAt })
const names = (tags: readonly { name: string }[]) => tags.map((t) => t.name)
const added = { key: null }
const allDefaults = TAG_KINDS.flatMap((kind) => DEFAULT_TAGS[kind].map((t) => ({ ...t, kind })))

describe('振る舞い(B)', () => {
  test('B-001: メモと品目のタグは自分で足せて、自分で足したタグは消せる', () => {
    expect(parseTagInput({ kind: 'memo', name: 'ちょっと辛い' })).toEqual({ ok: true, value: { kind: 'memo', name: 'ちょっと辛い' } })
    expect(parseTagInput({ kind: 'course', name: '麺' })).toEqual({ ok: true, value: { kind: 'course', name: '麺' } })
    expect(canDeleteTag(added)).toBe(true)
  })

  test('B-002: タグは品目・評価・メモの3種類。時間はタグではない', () => {
    expect(TAG_KINDS).toEqual(['course', 'rating', 'memo'])
    expect(parseTagInput({ kind: 'meal', name: 'お弁当' })).toMatchObject({ ok: false })
    expect(parseTagInput({ kind: 'reaction', name: 'ちょっと辛い' })).toMatchObject({ ok: false })
  })

  test('B-003: 最初からあるタグは消せない', () => {
    expect(allDefaults.some(canDeleteTag)).toBe(false)
  })

  test('B-004: 最初からある評価は 最高・リピあり・soso・微妙・苦手、メモは 失敗・リベンジ・レンジでラクチン、品目は 主食・主菜・副菜・汁物・デザート', () => {
    expect(names(DEFAULT_TAGS.rating)).toEqual(['最高', 'リピあり', 'soso', '微妙', '苦手'])
    expect(names(DEFAULT_TAGS.memo)).toEqual(['失敗', 'リベンジ', 'レンジでラクチン'])
    expect(names(DEFAULT_TAGS.course)).toEqual(['主食', '主菜', '副菜', '汁物', 'デザート'])
  })

  test('B-005: 評価の点数は 最高 +2・リピあり +1・soso 0・微妙 -1・苦手 -2。メモと品目に点数は無い', () => {
    expect(DEFAULT_TAGS.rating.map((t) => [t.name, ratingScore(t)])).toEqual([
      ['最高', 2],
      ['リピあり', 1],
      ['soso', 0],
      ['微妙', -1],
      ['苦手', -2],
    ])
    expect([...DEFAULT_TAGS.memo, ...DEFAULT_TAGS.course, added].map(ratingScore).every((s) => s === null)).toBe(true)
  })

  test('B-006: 自分で足すタグの名前は19文字まで(iPhone SE で1行に収まる)', () => {
    expect(TAG_NAME_MAX).toBe(19)
    expect(parseTagInput({ kind: 'course', name: 'あ'.repeat(19) })).toMatchObject({ ok: true })
    expect(parseTagInput({ kind: 'course', name: 'あ'.repeat(20) })).toMatchObject({ ok: false })
  })

  test('B-007: タグは品目・評価・メモの順に並べる', () => {
    const tags = [tag('memo', '失敗', 1), tag('rating', '最高', 2), tag('course', '主菜', 3)]
    expect(names(orderTags(tags))).toEqual(['主菜', '最高', '失敗'])
  })

  test('B-008: 同じ種類の中では、最初からあるタグが決まった順で前に並び、作った時刻には左右されない', () => {
    const tags = [tag('course', 'デザート', 1), tag('course', '主菜', 3), tag('course', '主食', 2)]
    expect(names(orderTags(tags))).toEqual(['主食', '主菜', 'デザート'])
  })

  test('B-009: 自分で足したタグは、最初からあるタグの後ろに、足した順で並ぶ', () => {
    const tags = [
      tag('memo', 'しょっぱい', 300),
      tag('memo', 'リベンジ', 999),
      tag('memo', 'ちょっと辛い', 200),
      tag('memo', '失敗', 1000),
    ]
    expect(names(orderTags(tags))).toEqual(['失敗', 'リベンジ', 'ちょっと辛い', 'しょっぱい'])
  })

  test('B-010: 種類ごとにまとめるときは、品目・評価・メモの順にして、同じ種類の中の順は変えない', () => {
    const frequent = [
      tag('memo', 'リベンジ', 0),
      tag('rating', 'リピあり', 0),
      tag('course', '副菜', 0),
      tag('memo', '失敗', 0),
      tag('rating', '最高', 0),
      tag('course', '主菜', 0),
    ]
    expect(names(groupByKind(frequent))).toEqual(['副菜', '主菜', 'リピあり', '最高', 'リベンジ', '失敗'])
  })

  test('B-011: おすすめから外す「苦手」は、最初からある苦手の評価', () => {
    expect(names(allDefaults.filter(isDislikedTag))).toEqual(['苦手'])
    expect(isDislikedTag(added)).toBe(false)
  })

  test('B-012: 最初からあるタグの名前を変えても、点数・苦手の数え方、消せないこと、並ぶ順は変わらない', () => {
    const renamed = DEFAULT_TAGS.rating.map((t, i) => ({ ...t, kind: 'rating' as const, name: `${t.name}(新)`, createdAt: -i }))
    expect(renamed.map(ratingScore)).toEqual([2, 1, 0, -1, -2])
    expect(renamed.filter(isDislikedTag).map((t) => t.key)).toEqual(['dislike'])
    expect(renamed.some(canDeleteTag)).toBe(false)
    expect(orderTags(renamed).map((t) => t.key)).toEqual(DEFAULT_TAGS.rating.map((t) => t.key))
  })

  test('B-013: 評価のタグは自分で足せない', () => {
    expect(TAG_KINDS.filter(canAddTags)).toEqual(['course', 'memo'])
    expect(parseTagInput({ kind: 'rating', name: 'まあまあ' })).toEqual({ ok: false, error: '評価のタグは足せません' })
  })
})

describe('性質(P)', () => {
  const kind = fc.constantFrom<TagKind>(...TAG_KINDS)
  const anyTag = fc.oneof(
    kind.chain((k) =>
      fc.constantFrom(...DEFAULT_TAGS[k]).chain(({ key, name }) =>
        fc.record({ kind: fc.constant(k), name: fc.constant(name), key: fc.constant<TagKey | null>(key), createdAt: fc.nat() }),
      ),
    ),
    fc.record({ kind, name: fc.string({ minLength: 1 }).map((s) => `足した:${s}`), key: fc.constant(null), createdAt: fc.nat() }),
  )
  const isDefault = (t: { key: TagKey | null }) => t.key !== null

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
