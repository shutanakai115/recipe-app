export type SceneBeat = { kind: string; ms: number | null; stop?: boolean; moves?: boolean; index?: number }

const beat = (kind: string, ms: number): SceneBeat => ({ kind, ms })
const stop = (kind: string, ms: number): SceneBeat => ({ kind, ms, stop: true })
const move = (kind: string, ms: number): SceneBeat => ({ kind, ms, moves: true })
const wait = (kind: string): SceneBeat => ({ kind, ms: null, stop: true })

export const arrivalBeats = (opened: boolean): SceneBeat[] => [
  move('near', 1000),
  ...(opened ? [] : [wait('bundle')]),
  beat('rustle', 260),
  beat('unwrap', 620),
  beat('stare', 1500),
  beat('mutter', 1100),
  beat('stretch', 700),
  wait('naming'),
  beat('named', 1900),
]

export const growthBeats = (): SceneBeat[] => [
  move('itch', 800),
  beat('spotlight', 450),
  beat('sway', 900),
  beat('crouch', 360),
  beat('swell', 520),
  beat('wonder', 1300),
  move('catchUp', 420),
  beat('silhouette', 260),
  stop('burst', 1100),
  beat('grown', 2400),
]

export const farewellBeats = (memories: number): SceneBeat[] => [
  move('near', 700),
  beat('settle', 1300),
  beat('well', 1700),
  beat('pause', 1200),
  beat('announce', 2400),
  beat('hush', 1500),
  move('aside', 900),
  beat('lightUp', 700),
  ...Array.from({ length: memories }, (_, index) => ({ ...beat('memory', 2900), index })),
  beat('lightDown', 600),
  move('return', 900),
  beat('cook', 3000),
  beat('serve', 1100),
  wait('farewell'),
  beat('clear', 900),
  beat('bow', 1500),
  beat('likewise', 2200),
  move('stepOut', 2600),
  beat('halt', 1300),
  beat('turn', 1500),
  beat('silent', 1700),
  beat('goodbye', 2200),
  move('leave', 3000),
  beat('gone', 1800),
  beat('lightsOut', 1200),
  beat('empty', 5000),
  move('toWall', 2000),
  stop('hang', 1400),
  beat('departed', 3600),
]

export const settled = (beats: readonly SceneBeat[]): SceneBeat[] => beats.map((b) => (b.moves ? { ...b, ms: 0 } : b))

export const pressedTo = (beats: readonly SceneBeat[], at: number): number => {
  const next = at + 1
  if (beats[at]!.ms === null) return next
  const ahead = beats.slice(next).findIndex((b) => b.stop)
  return ahead < 0 ? beats.length : next + ahead
}
