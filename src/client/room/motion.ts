import { createSignal } from 'solid-js'
import { type RoomMove, launchMove, roomMove } from '~/lib/room-moves'
import { reducedMotion } from '../motion'
import { ROOM_ASSETS, type RoomTab, stopOf } from './scene'

export type RoomMotion =
  | { kind: 'launch'; move: RoomMove; from: null; to: RoomTab }
  | { kind: 'move'; move: RoomMove; from: RoomTab; to: RoomTab; go: () => void }

const [motion, setMotion] = createSignal<RoomMotion | null>(null)
export { motion as roomMotion }
export const endRoomMotion = () => setMotion(null)

let launched = false

export function playOpening(pathname: string) {
  if (launched) return
  launched = true
  const move = launchMove(pathname, reducedMotion())
  if (move) setMotion({ kind: 'launch', move, from: null, to: '/' })
}

const once = (run: () => void) => {
  let done = false
  return () => {
    if (done) return
    done = true
    run()
  }
}

export function panRoom(from: RoomTab, to: RoomTab, go: () => void) {
  const a = stopOf(from)
  const b = stopOf(to)
  const move = a && b ? roomMove(a, b, reducedMotion()) : null
  if (!move) return go()
  const current = motion()
  if (current?.kind === 'move') current.go()
  setMotion({ kind: 'move', move, from, to, go: once(go) })
}

export function preloadRoom() {
  for (const src of ROOM_ASSETS) new Image().src = src
}
