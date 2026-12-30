import { MOVE, type Move, forwardOnOpen, moveBlocker, moveHandoff, movedUrl } from '~/lib/move'
import { client, send } from './api'
import { hasNewDishDraft } from './new-dish-draft'
import { isStandalone } from './pwa'
import { flushMarks, hasUnsentMarks } from './sync'

const DEV_MOVE_OVERRIDE_KEY = 'dev-move'

function currentMove(): Move {
  if (!import.meta.env.DEV) return MOVE
  try {
    const raw = localStorage.getItem(DEV_MOVE_OVERRIDE_KEY)
    return raw ? (JSON.parse(raw) as Move) : MOVE
  } catch {
    return MOVE
  }
}

const move = currentMove()

export const onOldHost = movedUrl(location.href, move) !== null
export const newHost = move.to
export const handoff = moveHandoff(navigator.userAgent, isStandalone(), navigator.maxTouchPoints)

export function forwardToNewHost(signedOut: boolean): boolean {
  const to = forwardOnOpen(location.href, signedOut, move)
  if (to) location.replace(to)
  return to !== null
}

export type MoveOutcome =
  | { kind: 'blocked'; reason: string }
  | { kind: 'code'; code: string }
  | { kind: 'leaving' }

export async function moveToNewHost(): Promise<MoveOutcome> {
  await flushMarks()
  const blocker = moveBlocker({ unsentMarks: hasUnsentMarks(), newDishDraft: await hasNewDishDraft() })
  if (blocker) return { kind: 'blocked', reason: blocker }
  const { token, code } = await send(() => client.api.invites.move.$post(), { revalidate: false })
  if (handoff === 'code') return { kind: 'code', code }
  location.assign(movedUrl(new URL(`/join?t=${token}`, location.href).href, move)!)
  return { kind: 'leaving' }
}
