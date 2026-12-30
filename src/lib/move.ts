import type { JoinAs } from './auth'
import { installGuide } from './install'

export type Move = { from: string; to: string }

export const MOVE: Move = { from: 'jisui-log.uwagoto.workers.dev', to: 'cooking.uwagoto.com' }

export function movedUrl(href: string, move: Move): string | null {
  const url = new URL(href)
  if (url.hostname !== move.from) return null
  url.hostname = move.to
  return url.href
}

export function forwardOnOpen(href: string, signedOut: boolean, move: Move): string | null {
  if (!signedOut && new URL(href).pathname !== '/join') return null
  return movedUrl(href, move)
}

export type LeftBehind = { unsentMarks: boolean; newDishDraft: boolean }

export function moveBlocker({ unsentMarks, newDishDraft }: LeftBehind): string | null {
  if (unsentMarks) return '送れていない買い物の印があります。つながるところで、もう一度押してください'
  if (newDishDraft) return '書きかけの料理があります。登録するかクリアしてから移ってください'
  return null
}

export type Handoff = 'code' | 'link'

export function moveHandoff(userAgent: string, standalone: boolean, maxTouchPoints: number): Handoff {
  const ios = installGuide(userAgent, false, maxTouchPoints).startsWith('ios')
  return standalone && ios ? 'code' : 'link'
}

export type InviteBinding = { memberId: string | null; createdBySessionId: string | null }

export function joinAsFor(invite: InviteBinding, as: JoinAs): JoinAs {
  return invite.memberId === null ? as : { kind: 'member', memberId: invite.memberId }
}

export function sessionEndedByJoin(invite: InviteBinding): string | null {
  return invite.memberId === null ? null : invite.createdBySessionId
}
