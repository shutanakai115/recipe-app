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
