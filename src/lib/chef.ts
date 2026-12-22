import { daysBetween } from './dates'
import type { MealSlot } from './meal-slots'
import type { TagKey } from './tags'

export type Random = () => number

export const STAGES = ['baby', 'toddler', 'apprentice', 'cook', 'head'] as const
export type Stage = (typeof STAGES)[number]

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

export const MOODS = ['lively', 'calm'] as const
export type Mood = (typeof MOODS)[number]

const MOOD_OF: Record<Temper, Mood> = {
  curious: 'lively',
  competitive: 'lively',
  lively: 'lively',
  earlyBird: 'lively',
  glutton: 'lively',
  mellow: 'calm',
  craftsman: 'calm',
  nightOwl: 'calm',
  lazy: 'calm',
  easygoing: 'calm',
}

export const WAYS = ['night', 'adventure', 'devoted', 'together'] as const
export type Way = (typeof WAYS)[number]

const SIGNAL_OF_WAY: Record<Way, Temper> = {
  night: 'nightOwl',
  adventure: 'curious',
  devoted: 'craftsman',
  together: 'lively',
}

export const HIDDEN = ['devotee', 'nightKing', 'wanderer', 'exploder', 'duo', 'watcher'] as const
export type Hidden = (typeof HIDDEN)[number]

export const OUTCOMES = ['burnt', 'plain', 'great'] as const
export type Outcome = (typeof OUTCOMES)[number]

export type CookedDish = { dishId: string; slot: MealSlot; memos: readonly TagKey[]; cooks: number }
export type CookDay = { on: string; dishes: readonly CookedDish[] }

export type Growth = { days: readonly CookDay[]; since: string; opens: number }
export type Omen = { leaning: Temper | null; restless: boolean }

type Path =
  | { stage: 'baby' }
  | { stage: 'toddler'; mood: Mood }
  | { stage: 'apprentice'; mood: Mood; way: Way }
  | { stage: 'cook' | 'head'; mood: Mood; way: Way }
export type Chef = Path & { temper: Temper | null; hidden: Hidden | null; shiny: boolean }

export type FormId =
  | 'baby'
  | `toddler-${Mood}`
  | `apprentice-${Way}`
  | `cook-${Way}-${Mood}`
  | `head-${Way}-${Mood}`
  | Hidden

export const NEWBORN: Chef = { stage: 'baby', temper: null, hidden: null, shiny: false }

const pairs = (stage: 'cook' | 'head') => WAYS.flatMap((w) => MOODS.map((m) => `${stage}-${w}-${m}` as const))
export const FORMS: readonly FormId[] = [
  'baby',
  ...MOODS.map((m) => `toddler-${m}` as const),
  ...WAYS.map((w) => `apprentice-${w}` as const),
  ...pairs('cook'),
  ...pairs('head'),
  ...HIDDEN,
]

export const COOK_DAYS_PER_EVOLUTION = 6
const LEANING_FROM_DAY = 3
const RESTLESS_FROM_DAY = 5
const SIGNAL_WEIGHT = 3
const EVERYDAY_SIGNAL_WEIGHT = 1
const EVERYDAY_TEMPERS: readonly Temper[] = ['curious', 'craftsman']
const PREVIOUS_WEIGHT = 3
const MELLOW_GAP_DAYS = 3
const GLUTTON_DISHES = 3
const WATCHER_OPENS = 60
const WATCHER_SPAN_DAYS = 21
const SHINY_CHANCE = 1 / 64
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

function pickWeighted<T extends string>(items: readonly T[], weights: Record<T, number>, r: number): T {
  let at = r * items.reduce((sum, item) => sum + weights[item], 0)
  return items.find((item) => {
    at -= weights[item]
    return at < 0
  })!
}

const dishesBefore = (day: CookDay, days: readonly CookDay[]) =>
  new Set(days.filter((d) => d.on < day.on).flatMap((d) => d.dishes.map((dish) => dish.dishId)))

function tempersShownBy(day: CookDay, days: readonly CookDay[]): Record<Temper, boolean> {
  const earlier = days.filter((d) => d.on < day.on)
  const seen = dishesBefore(day, days)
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

function signalWeight(growth: Growth): (t: Temper) => number {
  const shown = daysOfStage(growth).map((day) => tempersShownBy(day, growth.days))
  const step = (t: Temper) => (EVERYDAY_TEMPERS.includes(t) ? EVERYDAY_SIGNAL_WEIGHT : SIGNAL_WEIGHT)
  return (t) => 1 + step(t) * shown.filter((s) => s[t]).length
}

export function temperWeights(growth: Growth, previous: Temper | null): Record<Temper, number> {
  const weightOf = signalWeight(growth)
  const entries = TEMPERS.map((t) => [t, weightOf(t) + (previous === t ? PREVIOUS_WEIGHT : 0)])
  return Object.fromEntries(entries) as Record<Temper, number>
}

export const rollTemper = (weights: Record<Temper, number>, r: number): Temper => pickWeighted(TEMPERS, weights, r)

export function wayWeights(growth: Growth): Record<Way, number> {
  const weightOf = signalWeight(growth)
  return Object.fromEntries(WAYS.map((w) => [w, weightOf(SIGNAL_OF_WAY[w])])) as Record<Way, number>
}

export const rollWay = (weights: Record<Way, number>, r: number): Way => pickWeighted(WAYS, weights, r)

export function hiddenOf(growth: Growth): Hidden | null {
  const days = daysOfStage(growth)
  if (days.length === 0) return null
  const dishes = days.flatMap((d) => d.dishes)
  const span = Math.max(...days.map((d) => daysBetween(growth.since, d.on)))
  const failedDays = days.filter((d) => d.dishes.some((dish) => dish.memos.includes('failed'))).length
  const met: Record<Hidden, boolean> = {
    devotee: new Set(dishes.map((d) => d.dishId)).size === 1,
    nightKing: dishes.every((d) => d.slot === 'late'),
    wanderer: days.every((day) => {
      const seen = dishesBefore(day, growth.days)
      return day.dishes.every((d) => !seen.has(d.dishId))
    }),
    exploder: failedDays * 2 >= days.length,
    duo: dishes.every((d) => d.cooks >= 2),
    watcher: growth.opens >= WATCHER_OPENS && span >= WATCHER_SPAN_DAYS,
  }
  return HIDDEN.find((h) => met[h]) ?? null
}

function grow(chef: Chef, temper: Temper, growth: Growth, random: Random): Path | 'graduated' {
  switch (chef.stage) {
    case 'baby':
      return { stage: 'toddler', mood: MOOD_OF[temper] }
    case 'toddler':
      return { stage: 'apprentice', mood: chef.mood, way: rollWay(wayWeights(growth), random()) }
    case 'apprentice':
      return { stage: 'cook', mood: MOOD_OF[temper], way: chef.way }
    case 'cook':
      return { stage: 'head', mood: chef.mood, way: chef.way }
    case 'head':
      return 'graduated'
  }
}

export function evolve(chef: Chef, growth: Growth, random: Random): Chef | 'graduated' {
  const temper = rollTemper(temperWeights(growth, chef.temper), random())
  const path = grow(chef, temper, growth, random)
  if (path === 'graduated') return path
  return { ...path, temper, hidden: hiddenOf(growth), shiny: random() < SHINY_CHANCE }
}

export function formOf(chef: Chef): FormId {
  if (chef.hidden !== null) return chef.hidden
  switch (chef.stage) {
    case 'baby':
      return 'baby'
    case 'toddler':
      return `toddler-${chef.mood}`
    case 'apprentice':
      return `apprentice-${chef.way}`
    case 'cook':
    case 'head':
      return `${chef.stage}-${chef.way}-${chef.mood}`
  }
}

export function omenOf(growth: Growth, previous: Temper | null): Omen {
  const count = cookDaysOfStage(growth)
  const weights = temperWeights(growth, previous)
  const top = Math.max(...TEMPERS.map((t) => weights[t]))
  const leaders = TEMPERS.filter((t) => weights[t] === top)
  return {
    leaning: count >= LEANING_FROM_DAY && leaders.length === 1 ? leaders[0]! : null,
    restless: count >= RESTLESS_FROM_DAY,
  }
}

export function outcomeOdds(stage: Stage, timesBefore: number): Record<Outcome, number> {
  const { burnt, plain, great } = ODDS[stage]
  const shift = Math.min(SKILL_STEP * timesBefore, SKILL_MAX, burnt)
  return { burnt: burnt - shift, plain, great: great + shift }
}

export const rollOutcome = (odds: Record<Outcome, number>, r: number): Outcome => pickWeighted(OUTCOMES, odds, r)

export const rollHappening = (r: number) => r < HAPPENING_CHANCE
