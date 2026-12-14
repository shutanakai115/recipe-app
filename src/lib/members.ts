import type { Validation } from './log-input'

// 「外していないメンバー」の人数の範囲
export const MIN_MEMBERS = 1
export const MAX_MEMBERS = 8

export function parseMemberName(raw: unknown): Validation<string> {
  const name = typeof raw === 'string' ? raw.trim() : ''
  if (!name || name.length > 20) return { ok: false, error: '名前は1〜20文字で入れてください' }
  return { ok: true, value: name }
}

// 追加と「戻す」は外していないメンバーが1人増える
export function checkCanAddMember(activeCount: number): Validation<null> {
  if (activeCount >= MAX_MEMBERS) return { ok: false, error: `メンバーは${MAX_MEMBERS}人までです` }
  return { ok: true, value: null }
}

export function checkCanArchiveMember(activeCount: number): Validation<null> {
  if (activeCount <= MIN_MEMBERS) return { ok: false, error: '最後の1人は外せません' }
  return { ok: true, value: null }
}

// 並び替えは、外していないメンバー全員を新しい順に並べた id の列で受け取る
export function checkReorder(activeIds: string[], requested: unknown): Validation<string[]> {
  const ids = Array.isArray(requested) ? requested.filter((v): v is string => typeof v === 'string') : []
  const same =
    ids.length === activeIds.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => activeIds.includes(id))
  if (!same) return { ok: false, error: 'メンバーが変わっています。開き直してください' }
  return { ok: true, value: ids }
}

export function moveItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list
  const next = [...list]
  ;[next[index], next[to]] = [next[to]!, next[index]!]
  return next
}
