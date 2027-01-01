export type Surface = 'screen' | 'book' | 'memo' | 'phone' | 'board'

export type PhaseKind = 'hold' | 'shrink' | 'close' | 'travel' | 'open' | 'grow' | 'fade-out' | 'fade-in'
export type Phase = { kind: PhaseKind; ms: number }
export type RoomMove = { phases: Phase[]; turnAt: number | null }
export type Stop = { surface: Surface; column: number }

const SHRINK: Record<Surface, number> = { screen: 300, book: 300, memo: 380, phone: 540, board: 380 }
const CLOSE: Record<Surface, number> = { screen: 220, book: 440, memo: 140, phone: 0, board: 160 }
const OPEN: Record<Surface, number> = { screen: 280, book: 400, memo: 140, phone: 0, board: 200 }
const GROW: Record<Surface, number> = { screen: 380, book: 380, memo: 480, phone: 480, board: 420 }
const travelMs = (columns: number) => 360 + 40 * columns
const ROOM_TRAVEL = 520

const timed = (phases: Phase[], turnAt: PhaseKind | null): RoomMove => {
  const kept = phases.filter((p) => p.ms > 0)
  return { phases: kept, turnAt: turnAt && kept.findIndex((p) => p.kind === turnAt) }
}

export function roomMove(from: Stop, to: Stop, reducedMotion: boolean): RoomMove | null {
  if (from.column === to.column) return null
  if (reducedMotion)
    return timed(
      [
        { kind: 'fade-out', ms: 120 },
        { kind: 'fade-in', ms: 160 },
      ],
      'fade-in',
    )
  return timed(
    [
      { kind: 'shrink', ms: SHRINK[from.surface] },
      { kind: 'close', ms: CLOSE[from.surface] },
      { kind: 'travel', ms: travelMs(Math.abs(to.column - from.column)) },
      { kind: 'open', ms: OPEN[to.surface] },
      { kind: 'grow', ms: GROW[to.surface] },
    ],
    'travel',
  )
}

export type Visit = { out: RoomMove; back: RoomMove }

export function visitMove(from: Stop, to: Stop, reducedMotion: boolean): Visit | null {
  const out = roomMove(from, to, false)
  const back = roomMove(to, from, false)
  return reducedMotion || !out || !back ? null : { out, back }
}

export function pullMove(from: Stop, reducedMotion: boolean): RoomMove | null {
  if (reducedMotion) return null
  return timed(
    [
      { kind: 'shrink', ms: SHRINK[from.surface] },
      { kind: 'close', ms: CLOSE[from.surface] },
      { kind: 'travel', ms: ROOM_TRAVEL },
    ],
    null,
  )
}

export function enterMove(to: Stop, reducedMotion: boolean): RoomMove | null {
  if (reducedMotion) return null
  return timed(
    [
      { kind: 'travel', ms: ROOM_TRAVEL },
      { kind: 'open', ms: OPEN[to.surface] },
      { kind: 'grow', ms: GROW[to.surface] },
    ],
    'travel',
  )
}

const intoTv = (hold: number) =>
  timed(
    [
      { kind: 'hold', ms: hold },
      { kind: 'travel', ms: ROOM_TRAVEL },
      { kind: 'open', ms: OPEN.screen },
      { kind: 'grow', ms: 420 },
    ],
    null,
  )

export const launchMove = (pathname: string, reducedMotion: boolean): RoomMove | null =>
  pathname !== '/' || reducedMotion ? null : intoTv(300)

export const programMove = (reducedMotion: boolean): RoomMove | null => (reducedMotion ? null : intoTv(700))

export const totalMs = (move: RoomMove) => move.phases.reduce((sum, p) => sum + p.ms, 0)

export function phaseAt(move: RoomMove, elapsed: number): { index: number; progress: number } {
  let start = 0
  for (const [index, phase] of move.phases.entries()) {
    if (elapsed < start + phase.ms) return { index, progress: Math.max(0, elapsed - start) / phase.ms }
    start += phase.ms
  }
  return { index: move.phases.length - 1, progress: 1 }
}
