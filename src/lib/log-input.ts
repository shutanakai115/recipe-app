import { normalizeLink } from './link'
import { parseTagIds } from './tags'

// 記録への自分の反応。反応のタグ(いくつでも)とコメント。どちらも空でもよい(空なら自分の反応を外す)
export type ReactionInput = { tagIds?: string[]; comment?: string }
export type ValidReaction = { tagIds: string[]; comment: string | null }

export type Validation<T> = { ok: true; value: T } | { ok: false; error: string }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

export function parseReferenceUrl(raw: unknown): Validation<string | null> {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return { ok: true, value: null }
  const link = normalizeLink(text)
  return link.ok ? { ok: true, value: link.url } : link
}

export function parseDishName(raw: unknown): Validation<string> {
  const name = typeof raw === 'string' ? raw.trim() : ''
  if (!name) return { ok: false, error: '料理名を入れてください' }
  if (name.length > 100) return { ok: false, error: '料理名は100文字までです' }
  return { ok: true, value: name }
}

export const COMMENT_MAX = 500

// ネットワーク越しに来た値なので、型が合っていても中身を全部確かめる
export function parseReaction(raw: unknown): Validation<ValidReaction> {
  if (!isRecord(raw)) return { ok: false, error: '入力が読めませんでした' }
  const tagIds = parseTagIds(raw.tagIds)
  if (!tagIds.ok) return tagIds
  const comment = typeof raw.comment === 'string' ? raw.comment.trim() : ''
  if (comment.length > COMMENT_MAX) return { ok: false, error: `コメントは${COMMENT_MAX}文字までです` }
  return { ok: true, value: { tagIds: tagIds.value, comment: comment || null } }
}
