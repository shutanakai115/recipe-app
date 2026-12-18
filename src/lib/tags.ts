import type { Validation } from './log-input'

export const TAG_KINDS = ['course', 'rating', 'memo'] as const
export type TagKind = (typeof TAG_KINDS)[number]

export const TAG_KIND_LABELS: Record<TagKind, string> = { course: '品目', rating: '評価', memo: 'メモ' }

type DefaultTag = { key: string; name: string }

export const DEFAULT_TAGS = {
  course: [
    { key: 'staple', name: '主食' },
    { key: 'main', name: '主菜' },
    { key: 'side', name: '副菜' },
    { key: 'soup', name: '汁物' },
    { key: 'dessert', name: 'デザート' },
  ],
  rating: [
    { key: 'best', name: '最高', score: 2 },
    { key: 'repeat', name: 'リピあり', score: 1 },
    { key: 'soso', name: 'soso', score: 0 },
    { key: 'meh', name: '微妙', score: -1 },
    { key: 'dislike', name: '苦手', score: -2 },
  ],
  memo: [
    { key: 'failed', name: '失敗' },
    { key: 'retry', name: 'リベンジ' },
    { key: 'microwave', name: 'レンジでラクチン' },
  ],
} as const satisfies {
  course: readonly DefaultTag[]
  rating: readonly (DefaultTag & { score: number })[]
  memo: readonly DefaultTag[]
}

export type TagKey = (typeof DEFAULT_TAGS)[TagKind][number]['key']

export type Tag = { id: string; kind: TagKind; name: string; key: TagKey | null }

export const canDeleteTag = (tag: Pick<Tag, 'key'>) => tag.key === null

const kindRank = (tag: Pick<Tag, 'kind'>) => TAG_KINDS.indexOf(tag.kind)

export const groupByKind = <T extends Pick<Tag, 'kind'>>(tags: T[]): T[] => tags.toSorted((a, b) => kindRank(a) - kindRank(b))

const defaultRank = (tag: Pick<Tag, 'kind' | 'key'>) => {
  const at = DEFAULT_TAGS[tag.kind].findIndex((t) => t.key === tag.key)
  return at === -1 ? Number.POSITIVE_INFINITY : at
}

export function orderTags<T extends Pick<Tag, 'kind' | 'key'> & { createdAt: number }>(tags: T[]): T[] {
  return groupByKind(tags.toSorted((a, b) => defaultRank(a) - defaultRank(b) || a.createdAt - b.createdAt))
}

export const canAddTags = (kind: TagKind) => kind !== 'rating'

export const ratingScore = (tag: Pick<Tag, 'key'>): number | null =>
  DEFAULT_TAGS.rating.find((t) => t.key === tag.key)?.score ?? null

export const isDislikedTag = (tag: Pick<Tag, 'key'>) => tag.key === 'dislike'

export const TAG_NAME_MAX = 19

export type TagInput = { kind: TagKind; name: string }

export function parseTagInput(raw: unknown): Validation<TagInput> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const kind = TAG_KINDS.find((k) => k === data.kind)
  if (!kind) return { ok: false, error: 'タグの種類が読めませんでした' }
  if (!canAddTags(kind)) return { ok: false, error: '評価のタグは足せません' }
  const name = typeof data.name === 'string' ? data.name.replace(/\s+/g, ' ').trim() : ''
  if (!name) return { ok: false, error: 'タグの名前を入れてください' }
  if (name.length > TAG_NAME_MAX) return { ok: false, error: `タグは${TAG_NAME_MAX}文字までです` }
  return { ok: true, value: { kind, name } }
}

export function parseTagIds(raw: unknown, max = 30): Validation<string[]> {
  if (raw === undefined) return { ok: true, value: [] }
  if (!Array.isArray(raw)) return { ok: false, error: 'タグが読めませんでした' }
  const ids = [...new Set(raw.filter((v): v is string => typeof v === 'string' && v !== ''))]
  if (ids.length > max) return { ok: false, error: 'タグが多すぎます' }
  return { ok: true, value: ids }
}
