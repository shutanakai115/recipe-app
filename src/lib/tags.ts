import type { Validation } from './log-input'

// 家ごとのタグ。反応は記録に一人ずつ、品目は料理に、時間は予定に付ける
export const TAG_KINDS = ['reaction', 'course', 'meal'] as const
export type TagKind = (typeof TAG_KINDS)[number]

export type Tag = { id: string; kind: TagKind; name: string }

export const TAG_KIND_LABELS: Record<TagKind, string> = { reaction: '反応', course: '品目', meal: '時間' }

// 家を作ったときに入れるタグ。drizzle/0012_tags_reactions_outcome.sql と scripts/create-household.ts も同じ順で入れる
export const DEFAULT_TAGS: Record<TagKind, string[]> = {
  reaction: ['お気に入り', 'また食べたい', '苦手', '失敗'],
  course: ['主食', '主菜', '副菜', '汁物', 'デザート'],
  meal: ['朝食', '昼食', '夕食', '夜食'],
}

// 並び替えとおすすめは、反応のタグを名前で見る(消して同じ名前で足し直しても同じに効く)
export const LIKED_TAG_NAMES = ['また食べたい', 'お気に入り']
export const DISLIKED_TAG_NAME = '苦手'
// 予定の時間の初期値
export const DEFAULT_MEAL_NAME = '夕食'

export const TAG_NAME_MAX = 20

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

// 送られてきたタグの id の並び。重ねて送られても1つにする
export function parseTagIds(raw: unknown, max = 30): Validation<string[]> {
  if (raw === undefined) return { ok: true, value: [] }
  if (!Array.isArray(raw)) return { ok: false, error: 'タグが読めませんでした' }
  const ids = [...new Set(raw.filter((v): v is string => typeof v === 'string' && v !== ''))]
  if (ids.length > max) return { ok: false, error: 'タグが多すぎます' }
  return { ok: true, value: ids }
}
