import { normalizeLink } from './link'

export type RatingInput = { memberId: string; rating: number }

// 記録はいつも予定の「作った」から付ける。料理と日付は予定のもの
export type SaveLogInput = {
  planId: string
  comment: string
  ratings: RatingInput[]
  // 作った人の member id。0人でもよい
  cooks: string[]
}

export type ValidLog = {
  planId: string
  comment: string | null
  ratings: RatingInput[]
  cooks: string[]
}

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

// ネットワーク越しに来た値なので、型が合っていても中身を全部確かめる
export function validateLogInput(raw: unknown): Validation<ValidLog> {
  if (!isRecord(raw)) return { ok: false, error: '入力が読めませんでした' }
  if (typeof raw.planId !== 'string' || !raw.planId) return { ok: false, error: '予定が見つかりません' }

  const ratings: RatingInput[] = []
  for (const r of Array.isArray(raw.ratings) ? raw.ratings : []) {
    if (!isRecord(r) || typeof r.memberId !== 'string') continue
    if (!Number.isInteger(r.rating) || (r.rating as number) < 1 || (r.rating as number) > 5) {
      return { ok: false, error: '★は1〜5で付けてください' }
    }
    if (ratings.some((x) => x.memberId === r.memberId)) continue
    ratings.push({ memberId: r.memberId, rating: r.rating as number })
  }
  if (ratings.length === 0) return { ok: false, error: '少なくとも1人の★を付けてください' }

  const cooks = Array.isArray(raw.cooks)
    ? [...new Set(raw.cooks.filter((v): v is string => typeof v === 'string' && v !== ''))]
    : []

  const comment = typeof raw.comment === 'string' ? raw.comment.trim() : ''
  return { ok: true, value: { planId: raw.planId, comment: comment || null, ratings, cooks } }
}
