import type { Validation } from './log-input'

export const TAG_KINDS = ['course', 'reaction'] as const
export type TagKind = (typeof TAG_KINDS)[number]

export type Tag = { id: string; kind: TagKind; name: string }

export const TAG_KIND_LABELS: Record<TagKind, string> = { course: '品目', reaction: '反応' }

export const DEFAULT_TAGS: Record<TagKind, string[]> = {
  reaction: ['最高', 'リピあり', '苦手', '失敗', 'リベンジ', 'レンジでラクチン', 'soso'],
  course: ['主食', '主菜', '副菜', '汁物', 'デザート'],
}

export const canDeleteTag = (tag: Pick<Tag, 'kind' | 'name'>) => !DEFAULT_TAGS[tag.kind].includes(tag.name)

const kindRank = (tag: Pick<Tag, 'kind'>) => TAG_KINDS.indexOf(tag.kind)

export const groupByKind = <T extends Pick<Tag, 'kind'>>(tags: T[]): T[] => tags.toSorted((a, b) => kindRank(a) - kindRank(b))

const defaultRank = (tag: Pick<Tag, 'kind' | 'name'>) => {
  const at = DEFAULT_TAGS[tag.kind].indexOf(tag.name)
  return at === -1 ? Number.POSITIVE_INFINITY : at
}

export function orderTags<T extends Pick<Tag, 'kind' | 'name'> & { createdAt: number }>(tags: T[]): T[] {
  return groupByKind(tags.toSorted((a, b) => defaultRank(a) - defaultRank(b) || a.createdAt - b.createdAt))
}

export const LIKED_TAG_NAMES = ['リピあり', '最高']
export const DISLIKED_TAG_NAME = '苦手'

export const TAG_NAME_MAX = 19

export type TagInput = { kind: TagKind; name: string }

export function parseTagInput(raw: unknown): Validation<TagInput> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const kind = TAG_KINDS.find((k) => k === data.kind)
  if (!kind) return { ok: false, error: 'タグの種類が読めませんでした' }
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
