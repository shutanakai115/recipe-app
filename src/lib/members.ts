import type { Validation } from './log-input'

// 「外していないメンバー」の人数の範囲
export const MIN_MEMBERS = 1
export const MAX_MEMBERS = 8

export function parseMemberName(raw: unknown): Validation<string> {
  const name = typeof raw === 'string' ? raw.trim() : ''
  if (!name || name.length > 20) return { ok: false, error: '名前は1〜20文字で入れてください' }
  return { ok: true, value: name }
}

// 操作している端末の人と、家の持ち主(まだ誰も入っていない家は null)
export type Viewer = { memberId: string; ownerId: string | null }

// 断る理由。403 は「その人にはできない」、409 は「今の家の状態ではできない」
export type Permission = { ok: true } | { ok: false; status: 403 | 409; error: string }

const OK: Permission = { ok: true }
const ONLY_OWNER: Permission = { ok: false, status: 403, error: '家の持ち主だけができます' }

export const isOwner = (viewer: Viewer) => viewer.ownerId !== null && viewer.ownerId === viewer.memberId

// メンバーを外す。持ち主だけができ、持ち主自身と最後の1人は外せない
export function canArchiveMember(viewer: Viewer, targetId: string, activeCount: number): Permission {
  if (!isOwner(viewer)) return ONLY_OWNER
  if (targetId === viewer.ownerId) return { ok: false, status: 409, error: '持ち主は外せません' }
  if (activeCount <= MIN_MEMBERS) return { ok: false, status: 409, error: '最後の1人は外せません' }
  return OK
}

// 外したメンバーを戻す。持ち主だけができ、8人を超えては戻せない
export function canRestoreMember(viewer: Viewer, activeCount: number): Permission {
  if (!isOwner(viewer)) return ONLY_OWNER
  if (activeCount >= MAX_MEMBERS) return { ok: false, status: 409, error: `メンバーは${MAX_MEMBERS}人までです` }
  return OK
}

// 名前は自分のだけ直せる(持ち主もほかの人の名前は直せない)
export function canRenameMember(viewer: Viewer, targetId: string): Permission {
  return targetId === viewer.memberId ? OK : { ok: false, status: 403, error: '自分の名前だけ直せます' }
}

// 端末のログアウト。自分の端末は誰でも、ほかの端末は持ち主だけ
export function canRevokeSession(viewer: Viewer, isOwnSession: boolean): Permission {
  return isOwnSession || isOwner(viewer) ? OK : ONLY_OWNER
}
