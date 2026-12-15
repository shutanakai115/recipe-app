import type { Validation } from './log-input'

export const MIN_MEMBERS = 1
export const MAX_MEMBERS = 8

export function parseMemberName(raw: unknown): Validation<string> {
  const name = typeof raw === 'string' ? raw.trim() : ''
  if (!name || name.length > 20) return { ok: false, error: '名前は1〜20文字で入れてください' }
  return { ok: true, value: name }
}

export type Viewer = { memberId: string; ownerId: string | null }

export type Permission = { ok: true } | { ok: false; status: 403 | 409; error: string }

const OK: Permission = { ok: true }
const ONLY_OWNER: Permission = { ok: false, status: 403, error: '家の持ち主だけができます' }

export const isOwner = (viewer: Viewer) => viewer.ownerId === viewer.memberId

export function canArchiveMember(viewer: Viewer, targetId: string): Permission {
  if (!isOwner(viewer)) return ONLY_OWNER
  if (targetId === viewer.ownerId) return { ok: false, status: 409, error: '持ち主は外せません' }
  return OK
}

export function canRestoreMember(viewer: Viewer, activeCount: number): Permission {
  if (!isOwner(viewer)) return ONLY_OWNER
  if (activeCount >= MAX_MEMBERS) return { ok: false, status: 409, error: `メンバーは${MAX_MEMBERS}人までです` }
  return OK
}

export function canRenameMember(viewer: Viewer, targetId: string): Permission {
  return targetId === viewer.memberId ? OK : { ok: false, status: 403, error: '自分の名前だけ直せます' }
}

export function canRevokeSession(viewer: Viewer, isOwnSession: boolean): Permission {
  return isOwnSession || isOwner(viewer) ? OK : ONLY_OWNER
}
