import {
  type Chef,
  type CookDay,
  type Growth,
  NEWBORN,
  type Outcome,
  type Random,
  STAGES,
  type Stage,
  evolutionDue,
  evolve,
  outcomeOdds,
  rollHappening,
  rollOutcome,
} from './chef'
import { addDays } from './dates'
import type { MealSlot } from './meal-slots'
import type { TagKey } from './tags'

export type LoggedDish = { dishId: string; memos: readonly TagKey[]; cooks: number; logged: number }
export type MealRecord = { on: string; slot: MealSlot; finished: boolean; dishes: readonly LoggedDish[] }

export function cookDaysOf(meals: readonly MealRecord[]): CookDay[] {
  const finished = meals.filter((m) => m.finished)
  return [...new Set(finished.map((m) => m.on))].map((on) => ({
    on,
    dishes: finished
      .filter((m) => m.on === on)
      .flatMap((m) => m.dishes.map(({ dishId, memos, cooks }) => ({ dishId, slot: m.slot, memos, cooks }))),
  }))
}

export const chefDishOf = (dishes: readonly LoggedDish[]): string | undefined =>
  dishes.toSorted((a, b) => a.logged - b.logged)[0]?.dishId

export type ChefCook = { chefId: string; dishId: string }

export const timesBefore = (cooked: readonly ChefCook[], chefId: string, dishId: string) =>
  cooked.filter((c) => c.chefId === chefId && c.dishId === dishId).length

export const REOPEN_GAP_MS = 30 * 60 * 1000

export const countsAsOpen = (lastOpenedAt: number | null, now: number) =>
  lastOpenedAt === null || now - lastOpenedAt > REOPEN_GAP_MS

export type ChefForm = { chef: Chef; since: string }

const stageRank = (form: ChefForm) => STAGES.indexOf(form.chef.stage)

export const formNow = (bornOn: string, forms: readonly ChefForm[]): ChefForm =>
  forms.toSorted((a, b) => stageRank(a) - stageRank(b)).at(-1) ?? { chef: NEWBORN, since: addDays(bornOn, -1) }

export type Grown = { next: Chef | 'graduated'; on: string }

export function growUp(now: ChefForm, growth: Omit<Growth, 'since'>, random: Random): Grown | null {
  const ofStage = { ...growth, since: now.since }
  if (!evolutionDue(ofStage)) return null
  const on = growth.days.map((d) => d.on).toSorted().at(-1)!
  return { next: evolve(now.chef, ofStage, random), on }
}

export type Cooking = { outcome: Outcome; happening: boolean }

export const cook = (stage: Stage, timesBefore: number, random: Random): Cooking => ({
  outcome: rollOutcome(outcomeOdds(stage, timesBefore), random()),
  happening: rollHappening(random()),
})
