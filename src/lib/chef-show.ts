import type { FormId, Outcome, Random, Way } from './chef'

export type Sprite = 'baby' | 'toddler' | 'toddler-calm' | `apprentice-${Way}` | 'cook' | 'watcher'

const DRAWN: Partial<Record<FormId, Sprite>> = {
  baby: 'baby',
  'toddler-lively': 'toddler',
  'toddler-calm': 'toddler-calm',
  'apprentice-night': 'apprentice-night',
  'apprentice-adventure': 'apprentice-adventure',
  'apprentice-devoted': 'apprentice-devoted',
  'apprentice-together': 'apprentice-together',
  watcher: 'watcher',
}

export const spriteOf = (form: FormId): Sprite => DRAWN[form] ?? 'cook'

export type Growing = 'grew' | 'graduated' | null
export type BeatKind = 'walk' | 'cook' | 'serve' | 'eat' | 'verdict' | 'cheer' | 'glow' | 'reveal'
export type Beat = { kind: BeatKind; ms: number }

const SHOW_MS = {
  walk: 600,
  cook: 2000,
  serve: 700,
  eat: 1500,
  verdict: { burnt: 1500, plain: 900, great: 1800 },
  cheer: { plain: 600, great: 2200 } as Partial<Record<Outcome, number>>,
  glow: 1400,
  reveal: 1600,
}

export const cookShow = (outcome: Outcome, growing: Growing): Beat[] => {
  const cheer = SHOW_MS.cheer[outcome]
  return [
    { kind: 'walk', ms: SHOW_MS.walk },
    { kind: 'cook', ms: SHOW_MS.cook },
    { kind: 'serve', ms: SHOW_MS.serve },
    { kind: 'eat', ms: SHOW_MS.eat },
    { kind: 'verdict', ms: SHOW_MS.verdict[outcome] },
    ...(cheer ? [{ kind: 'cheer' as const, ms: cheer }] : []),
    ...(growing
      ? [
          { kind: 'glow' as const, ms: SHOW_MS.glow },
          { kind: 'reveal' as const, ms: SHOW_MS.reveal },
        ]
      : []),
  ]
}

export const REACTIONS = ['hop', 'turn', 'say'] as const
export type Reaction = (typeof REACTIONS)[number]

export const reactionOf = (random: Random): Reaction => REACTIONS[Math.floor(random() * REACTIONS.length)]!
