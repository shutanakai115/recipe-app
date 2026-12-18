import { createSignal } from 'solid-js'
import { reducedMotion } from '../motion'
import { ROOM_ASSETS, type RoomTab } from './scene'

export type RoomMotion = { kind: 'open' } | { kind: 'pan'; from: RoomTab; to: RoomTab; go: () => void }

const [motion, setMotion] = createSignal<RoomMotion | null>(null)
export { motion as roomMotion }
export const endRoomMotion = () => setMotion(null)

let launched = false

export function playOpening(pathname: string) {
  if (launched) return
  launched = true
  if (pathname === '/' && !reducedMotion()) setMotion({ kind: 'open' })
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
  if (from === to || reducedMotion()) return go()
  const current = motion()
  if (current?.kind === 'pan') current.go()
  setMotion({ kind: 'pan', from, to, go: once(go) })
}

export function preloadRoom() {
  for (const src of ROOM_ASSETS) new Image().src = src
}
