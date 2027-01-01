import { createSignal } from 'solid-js'
import { reducedMotion } from './motion'

export const onAir = (pathname: string) => pathname === '/cook'

export type SnowTiming = { swap: number; off: number }
export const CHANNEL_FLIP: SnowTiming = { swap: 140, off: 320 }
export const SWITCH_ON: SnowTiming = { swap: 160, off: 420 }

const [snow, setSnow] = createSignal(0)
const [snowHeld, setSnowHeld] = createSignal(false)
export { snow, snowHeld }

let snowOff: ReturnType<typeof setTimeout> | undefined

export function flashSnow(swap: () => void, timing: SnowTiming = CHANNEL_FLIP) {
  setSnowHeld(false)
  if (reducedMotion()) {
    setSnow(0)
    return swap()
  }
  clearTimeout(snowOff)
  setSnow(1)
  setTimeout(swap, timing.swap)
  snowOff = setTimeout(() => setSnow(0), timing.off)
}

export function holdSnow(level: number) {
  if (reducedMotion()) return
  setSnowHeld(true)
  setSnow(level)
}

export function releaseSnow() {
  setSnowHeld(false)
  setSnow(0)
}

export type Channel = { number: number; count: number; next: string }

export type Turn = (by: 1 | -1) => void

const [tuned, setTuned] = createSignal<{ channel: Channel; turn: Turn | null } | null>(null)
export { tuned }

export const tuneIn = (channel: Channel, turn: Turn) => setTuned({ channel, turn })
export const tuneOut = () => setTuned((current) => current && { ...current, turn: null })
