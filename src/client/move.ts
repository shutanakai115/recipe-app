import { MOVE, type Move, forwardOnOpen, moveBlocker, movedUrl } from '~/lib/move'
import { client, send } from './api'
import { hasNewDishDraft } from './new-dish-draft'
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

export function forwardToNewHost(signedOut: boolean): boolean {
  const to = forwardOnOpen(location.href, signedOut, move)
  if (to) location.replace(to)
  return to !== null
}

export async function moveToNewHost(): Promise<string | null> {
  await flushMarks()
  const blocker = moveBlocker({ unsentMarks: hasUnsentMarks(), newDishDraft: await hasNewDishDraft() })
  if (blocker) return blocker
  const { token } = await send(() => client.api.invites.move.$post(), { revalidate: false })
  location.assign(movedUrl(new URL(`/join?t=${token}`, location.href).href, move)!)
  return null
}
