import { createSignal } from 'solid-js'
import { type RoomMove, type Visit, launchMove, roomMove, visitMove } from '~/lib/room-moves'
import { reducedMotion } from '../motion'
import { ROOM_ASSETS, type Rect, type RoomTab, stopOf } from './scene'

export type RoomMotion =
  | { kind: 'launch'; move: RoomMove; from: null; to: RoomTab }
  | { kind: 'move'; move: RoomMove; from: RoomTab; to: RoomTab; go: () => void }
  | { kind: 'visit'; visit: Visit; from: RoomTab; to: RoomTab; arrive: (inRoom: boolean) => void; left: Promise<Rect | null> }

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

export type Placing = { day: string; inRoom: boolean }

const [placing, setPlacing] = createSignal<Placing | null>(null)
export { placing }

let leaveCounter: ((sheet: Rect | null) => void) | null = null

export function visitCounter(from: RoomTab | undefined, day: string) {
  const a = from && stopOf(from)
  const b = stopOf('place')
  const visit = a && b ? visitMove(a, b, reducedMotion()) : null
  if (!from || !visit || motion()) return setPlacing({ day, inRoom: false })
  const left = new Promise<Rect | null>((resolve) => (leaveCounter = resolve))
  setMotion({ kind: 'visit', visit, from, to: 'place', arrive: (inRoom) => setPlacing({ day, inRoom }), left })
}

export function closePlacing() {
  const box = document.querySelector('[data-room-sheet]')?.getBoundingClientRect()
  setPlacing(null)
  leaveCounter?.(box ? { x: box.left, y: box.top, w: box.width, h: box.height } : null)
  leaveCounter = null
}

export function preloadRoom() {
  for (const src of ROOM_ASSETS) new Image().src = src
}
