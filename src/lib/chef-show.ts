import { type FormId, HIDDEN, type Hidden, type Mood, type Outcome, type Random, type Way } from './chef'

type CookSprite = Exclude<`cook-${Way}-${Mood}`, 'cook-night-lively'>
export type Sprite = 'baby' | 'toddler' | 'toddler-calm' | `apprentice-${Way}` | 'cook' | CookSprite | Hidden

const DRAWN: Partial<Record<FormId, Sprite>> = {
  baby: 'baby',
  'toddler-lively': 'toddler',
  'toddler-calm': 'toddler-calm',
  'apprentice-night': 'apprentice-night',
  'apprentice-adventure': 'apprentice-adventure',
  'apprentice-devoted': 'apprentice-devoted',
  'apprentice-together': 'apprentice-together',
  'cook-night-calm': 'cook-night-calm',
  'cook-adventure-lively': 'cook-adventure-lively',
  'cook-adventure-calm': 'cook-adventure-calm',
  'cook-devoted-lively': 'cook-devoted-lively',
  'cook-devoted-calm': 'cook-devoted-calm',
  'cook-together-lively': 'cook-together-lively',
  'cook-together-calm': 'cook-together-calm',
  'head-night-calm': 'cook-night-calm',
  'head-adventure-lively': 'cook-adventure-lively',
  'head-adventure-calm': 'cook-adventure-calm',
  'head-devoted-lively': 'cook-devoted-lively',
  'head-devoted-calm': 'cook-devoted-calm',
  'head-together-lively': 'cook-together-lively',
  'head-together-calm': 'cook-together-calm',
  ...Object.fromEntries(HIDDEN.map((h) => [h, h])),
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
