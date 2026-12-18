import type { Validation } from './log-input'
import { type Tag, parseTagIds } from './tags'

export type ReactionChoice = { ratingTagId: string | null; memoTagIds: string[] }
export type ReactionInput = { ratingTagId?: string | null; memoTagIds?: string[]; comment?: string }
export type ValidReaction = ReactionChoice & { comment: string | null }

export const COMMENT_MAX = 500
export const STALE_APP = 'アプリが古いままです。読み込み直してから、もう一度保存してください'

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

function parseRating(raw: unknown): Validation<string | null> {
  if (raw === undefined || raw === null) return { ok: true, value: null }
  if (typeof raw === 'string' && raw) return { ok: true, value: raw }
  return { ok: false, error: '評価が読めませんでした' }
}

export function parseReaction(raw: unknown): Validation<ValidReaction> {
  if (!isRecord(raw)) return { ok: false, error: '入力が読めませんでした' }
  if ('tagIds' in raw) return { ok: false, error: STALE_APP }
  const ratingTagId = parseRating(raw.ratingTagId)
  if (!ratingTagId.ok) return ratingTagId
  const memoTagIds = parseTagIds(raw.memoTagIds)
  if (!memoTagIds.ok) return memoTagIds
  const comment = typeof raw.comment === 'string' ? raw.comment.trim() : ''
  if (comment.length > COMMENT_MAX) return { ok: false, error: `コメントは${COMMENT_MAX}文字までです` }
  return { ok: true, value: { ratingTagId: ratingTagId.value, memoTagIds: memoTagIds.value, comment: comment || null } }
}

export const pickRating = (current: string | null, tapped: string): string | null => (current === tapped ? null : tapped)

export const reactionTagIds = ({ ratingTagId, memoTagIds }: ReactionChoice) => [
  ...(ratingTagId === null ? [] : [ratingTagId]),
  ...memoTagIds,
]

export function splitReaction(tagIds: string[], tags: Pick<Tag, 'id' | 'kind'>[]): ReactionChoice {
  const kindOf = (id: string) => tags.find((t) => t.id === id)?.kind
  return {
    ratingTagId: tagIds.find((id) => kindOf(id) === 'rating') ?? null,
    memoTagIds: tagIds.filter((id) => kindOf(id) === 'memo'),
  }
}
