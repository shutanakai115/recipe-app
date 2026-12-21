import { daysBetween } from './dates'
import type { MealSlot } from './meal-slots'
import type { TagKey } from './tags'

export type Random = () => number

export const STAGES = ['baby', 'toddler', 'apprentice', 'cook', 'head'] as const
export type Stage = (typeof STAGES)[number]

export const LINEAGES = ['chuka', 'teishoku', 'bistro', 'patissier', 'spice', 'microwave', 'anything'] as const
export type Lineage = (typeof LINEAGES)[number]

export const TEMPERS = [
  'nightOwl',
  'earlyBird',
  'curious',
  'craftsman',
  'easygoing',
  'competitive',
  'lively',
  'glutton',
  'lazy',
  'mellow',
] as const
export type Temper = (typeof TEMPERS)[number]

export const RARES = ['twins', 'giant', 'ghost', 'watcher'] as const
export type Rare = (typeof RARES)[number]

export const OUTCOMES = ['burnt', 'plain', 'great'] as const
export type Outcome = (typeof OUTCOMES)[number]

export const BIRTH_PARTS = {
  beard: ['none', 'toothbrush', 'kaiser', 'bushy'],
  brow: ['thin', 'thick', 'unibrow'],
  build: ['slim', 'regular', 'round'],
  hair: ['bald', 'sidePart', 'bushy', 'pompadour'],
} as const
export type Birth = { [K in keyof typeof BIRTH_PARTS]: (typeof BIRTH_PARTS)[K][number] }

export type CookedDish = { dishId: string; slot: MealSlot; memos: readonly TagKey[]; cooks: number }
export type CookDay = { on: string; dishes: readonly CookedDish[] }

export type Growth = { days: readonly CookDay[]; since: string; previous: Temper | null }
export type Omen = { leaning: Temper | null; restless: boolean }

export const COOK_DAYS_PER_EVOLUTION = 6
const LEANING_FROM_DAY = 3
const RESTLESS_FROM_DAY = 5
const SIGNAL_WEIGHT = 3
const EVERYDAY_SIGNAL_WEIGHT = 1
const EVERYDAY_TEMPERS: readonly Temper[] = ['curious', 'craftsman']
const PREVIOUS_WEIGHT = 3
const MELLOW_GAP_DAYS = 3
const GLUTTON_DISHES = 3
const RARE_CHANCE = 0.03
const RARE_CHANCE_ON_ANNIVERSARY = 0.06
const HAPPENING_CHANCE = 0.02
const SKILL_STEP = 5
const SKILL_MAX = 15

const ODDS: Record<Stage, Record<Outcome, number>> = {
  baby: { burnt: 60, plain: 35, great: 5 },
  toddler: { burnt: 45, plain: 45, great: 10 },
  apprentice: { burnt: 30, plain: 55, great: 15 },
  cook: { burnt: 15, plain: 65, great: 20 },
  head: { burnt: 5, plain: 70, great: 25 },
}

const pickFrom = <T>(items: readonly T[], r: number): T => items[Math.floor(r * items.length)]!

function pickWeighted<T extends string>(items: readonly T[], weights: Record<T, number>, r: number): T {
  let at = r * items.reduce((sum, item) => sum + weights[item], 0)
  return items.find((item) => {
    at -= weights[item]
    return at < 0
  })!
}

export function birthOf(random: Random): Birth {
  return {
    beard: pickFrom(BIRTH_PARTS.beard, random()),
    brow: pickFrom(BIRTH_PARTS.brow, random()),
    build: pickFrom(BIRTH_PARTS.build, random()),
    hair: pickFrom(BIRTH_PARTS.hair, random()),
  }
}

export const parseLineage = (raw: unknown): Lineage => LINEAGES.find((l) => l === raw) ?? 'anything'

export const nextStage = (stage: Stage): Stage | 'graduated' => STAGES[STAGES.indexOf(stage) + 1] ?? 'graduated'

function tempersShownBy(day: CookDay, days: readonly CookDay[]): Record<Temper, boolean> {
  const earlier = days.filter((d) => d.on < day.on)
  const seen = new Set(earlier.flatMap((d) => d.dishes.map((dish) => dish.dishId)))
  const has = (shows: (dish: CookedDish) => boolean) => day.dishes.some(shows)
  return {
    nightOwl: has((d) => d.slot === 'late'),
    earlyBird: has((d) => d.slot === 'breakfast'),
    curious: has((d) => !seen.has(d.dishId)),
    craftsman: has((d) => seen.has(d.dishId)),
    easygoing: has((d) => d.memos.includes('failed')),
    competitive: has((d) => d.memos.includes('retry')),
    lively: has((d) => d.cooks >= 2),
    glutton: has((d) => d.slot === 'snack') || day.dishes.length >= GLUTTON_DISHES,
    lazy: has((d) => d.memos.includes('microwave')),
    mellow: earlier.length > 0 && earlier.every((d) => daysBetween(d.on, day.on) >= MELLOW_GAP_DAYS),
  }
}

const daysOfStage = ({ days, since }: Growth) => days.filter((d) => d.on > since)

export const cookDaysOfStage = (growth: Growth) => daysOfStage(growth).length

export const evolutionDue = (growth: Growth) => cookDaysOfStage(growth) >= COOK_DAYS_PER_EVOLUTION

export function temperWeights(growth: Growth): Record<Temper, number> {
  const shown = daysOfStage(growth).map((day) => tempersShownBy(day, growth.days))
  const step = (t: Temper) => (EVERYDAY_TEMPERS.includes(t) ? EVERYDAY_SIGNAL_WEIGHT : SIGNAL_WEIGHT)
  const weightOf = (t: Temper) =>
    1 + step(t) * shown.filter((s) => s[t]).length + (growth.previous === t ? PREVIOUS_WEIGHT : 0)
  return Object.fromEntries(TEMPERS.map((t) => [t, weightOf(t)])) as Record<Temper, number>
}

export const rollTemper = (weights: Record<Temper, number>, r: number): Temper => pickWeighted(TEMPERS, weights, r)

export function omenOf(growth: Growth): Omen {
  const count = cookDaysOfStage(growth)
  const weights = temperWeights(growth)
  const top = Math.max(...TEMPERS.map((t) => weights[t]))
  const leaders = TEMPERS.filter((t) => weights[t] === top)
  return {
    leaning: count >= LEANING_FROM_DAY && leaders.length === 1 ? leaders[0]! : null,
    restless: count >= RESTLESS_FROM_DAY,
  }
}

export function rollRare(random: Random, anniversary: boolean): Rare | null {
  const chance = anniversary ? RARE_CHANCE_ON_ANNIVERSARY : RARE_CHANCE
  return random() < chance ? pickFrom(RARES, random()) : null
}

export function outcomeOdds(stage: Stage, timesBefore: number): Record<Outcome, number> {
  const { burnt, plain, great } = ODDS[stage]
  const shift = Math.min(SKILL_STEP * timesBefore, SKILL_MAX, burnt)
  return { burnt: burnt - shift, plain, great: great + shift }
}

export const rollOutcome = (odds: Record<Outcome, number>, r: number): Outcome => pickWeighted(OUTCOMES, odds, r)

export const rollHappening = (r: number) => r < HAPPENING_CHANCE
