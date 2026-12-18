import { normalizeLink } from './link'

export type Validation<T> = { ok: true; value: T } | { ok: false; error: string }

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
