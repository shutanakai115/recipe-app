import type { FormId, Outcome, Random } from './chef'

export type Sprite = 'baby' | 'toddler' | 'cook' | 'watcher'

const DRAWN: Record<string, Sprite> = {
  baby: 'baby',
  toddler: 'toddler',
  apprentice: 'toddler',
  cook: 'cook',
  head: 'cook',
  watcher: 'watcher',
}

export const spriteOf = (form: FormId): Sprite => DRAWN[form.split('-')[0]!] ?? 'cook'

export type Growing = 'grew' | 'graduated' | null
export type BeatKind = 'walk' | 'cook' | 'taste' | 'cheer' | 'glow' | 'reveal'
export type Beat = { kind: BeatKind; ms: number }

const MEAL: Record<Outcome, Beat[]> = {
  burnt: [
    { kind: 'walk', ms: 600 },
    { kind: 'cook', ms: 900 },
    { kind: 'taste', ms: 1500 },
  ],
  plain: [
    { kind: 'walk', ms: 600 },
    { kind: 'cook', ms: 900 },
    { kind: 'taste', ms: 900 },
    { kind: 'cheer', ms: 600 },
  ],
  great: [
    { kind: 'walk', ms: 600 },
    { kind: 'cook', ms: 1400 },
    { kind: 'taste', ms: 1800 },
    { kind: 'cheer', ms: 2200 },
  ],
}

const GROWING: Beat[] = [
  { kind: 'glow', ms: 1400 },
  { kind: 'reveal', ms: 1600 },
]

export const cookShow = (outcome: Outcome, growing: Growing): Beat[] => [
  ...MEAL[outcome],
  ...(growing ? GROWING : []),
]

export const REACTIONS = ['hop', 'turn', 'say'] as const
export type Reaction = (typeof REACTIONS)[number]

export const reactionOf = (random: Random): Reaction => REACTIONS[Math.floor(random() * REACTIONS.length)]!
