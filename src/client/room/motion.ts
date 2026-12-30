import { createSignal } from 'solid-js'
import { residentForm } from '~/lib/chef-scenes'
import { spriteOf } from '~/lib/chef-show'
import { type RoomMove, type Visit, launchMove, pullMove, roomMove, visitMove } from '~/lib/room-moves'
import { getChef } from '../api'
import { reducedMotion } from '../motion'
import type { ChefShow } from './Chef'
import { ROOM_ASSETS, type Rect, type RoomTab, stopOf } from './scene'
import { preload } from './sprites'

export type RoomMotion =
  | { kind: 'launch'; move: RoomMove; from: null; to: RoomTab }
  | { kind: 'move'; move: RoomMove; from: RoomTab; to: RoomTab; go: () => void }
  | { kind: 'visit'; visit: Visit; from: RoomTab; to: RoomTab; day: string }
  | { kind: 'rest'; pull: RoomMove | null; from: RoomTab | null; show: ChefShow | null }

const [motion, setMotion] = createSignal<RoomMotion | null>(null)
export { motion as roomMotion }

export type RoomPick = RoomTab | 'bundle' | 'name' | { chefId: string | null }

const [pick, setPick] = createSignal<((picked: RoomPick) => void) | null>(null)

export const endRoomMotion = () => {
  setPick(null)
  setMotion(null)
}

export function pullToRoom(from: RoomTab | undefined, show: ChefShow | null = null) {
  if (motion()) return
  const a = from && stopOf(from)
  setMotion({ kind: 'rest', pull: a ? pullMove(a, reducedMotion()) : null, from: from ?? null, show })
}

export const waitForPick = () => new Promise<RoomPick>((resolve) => setPick(() => resolve))

export function pickFromRoom(picked: RoomPick) {
  const take = pick()
  if (!take) return false
  setPick(null)
  take(picked)
  return true
}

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
  if (!from || !visit || motion()) return void openPlacing(day, false)
  setMotion({ kind: 'visit', visit, from, to: 'place', day })
}

export function openPlacing(day: string, inRoom: boolean) {
  setPlacing({ day, inRoom })
  return new Promise<Rect | null>((resolve) => (leaveCounter = resolve))
}

export function closePlacing() {
  const box = document.querySelector('[data-room-sheet]')?.getBoundingClientRect()
  setPlacing(null)
  leaveCounter?.(box ? { x: box.left, y: box.top, w: box.width, h: box.height } : null)
  leaveCounter = null
}

export function preloadRoom() {
  for (const src of ROOM_ASSETS) new Image().src = src
  void getChef()
    .then((chef) => preload(spriteOf(residentForm(chef.scenes, chef.form) ?? 'baby')))
    .catch(() => undefined)
}
