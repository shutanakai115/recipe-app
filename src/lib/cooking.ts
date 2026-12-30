import { type FormId, MOODS, WAYS } from './chef'
import type { MealSlot } from './meal-slots'

export type Recipe = { steps: string[]; tips: string[] }

const HEADER = /^【/
const BULLET = /^[・•]/
const BYLINE = /^by\s/i
const TIP = /^(?:[・•※]|コツ|ポイント)/
const INLINE_TIP = /(?<=[\s。])(?=コツ[:：]|ポイント[:：]|※)/
const MARKER = /(?<=^|[\s。])(?:\d+[.．)]|\(\d+\)|[①-⑳])(?!\d)/
const SENTENCE_END = /(?<=。)/

export function readRecipe(memo: string | null): Recipe {
  const stepLines: string[] = []
  const tips: string[] = []
  let hiding = false
  for (const raw of (memo ?? '').split('\n')) {
    const line = raw.trim()
    hiding = HEADER.test(line) || (hiding && BULLET.test(line))
    if (hiding || BYLINE.test(line)) continue
    for (const piece of line.split(INLINE_TIP)) {
      const text = piece.trim()
      ;(TIP.test(text) ? tips : stepLines).push(text)
    }
  }
  const steps = splitTrimmed(stepLines, MARKER)
  return { steps: steps.length === 1 ? splitTrimmed(steps, SENTENCE_END) : steps, tips }
}

const splitTrimmed = (texts: string[], at: RegExp) =>
  texts.flatMap((text) => text.split(at).map((piece) => piece.trim())).filter(Boolean)

export const canStartCooking = (date: string, started: boolean, planCount: number, today: string) =>
  date === today && !started && planCount > 0

export const servingsNote = (planServings: number, dishServings: number) =>
  planServings === dishServings ? null : `手順の分量は${dishServings}人分のままです`

export function progressLabel(done: number[], stepCount: number): string {
  if (stepCount === 0) return '-'
  const count = done.filter((index) => index < stepCount).length
  return count === 0 ? '' : `${count}/${stepCount}`
}

export type MealCooking = { open: string | null; done: Record<string, number[]> }
export type CookingLog = Record<string, MealCooking>

export const cookingKey = (date: string, meal: MealSlot) => `${date}|${meal}`

const NOT_STARTED: MealCooking = { open: null, done: {} }
const mealOf = (log: CookingLog, key: string) => log[key] ?? NOT_STARTED

export const openedDish = (log: CookingLog, key: string) => mealOf(log, key).open

export const doneSteps = (log: CookingLog, key: string, planId: string) => mealOf(log, key).done[planId] ?? []

export const openDish = (log: CookingLog, key: string, planId: string): CookingLog => ({
  ...log,
  [key]: { ...mealOf(log, key), open: planId },
})

export function toggleStep(log: CookingLog, key: string, planId: string, index: number): CookingLog {
  const meal = mealOf(log, key)
  const done = doneSteps(log, key, planId)
  const next = done.includes(index) ? done.filter((i) => i !== index) : [...done, index]
  return { ...log, [key]: { ...meal, done: { ...meal.done, [planId]: next } } }
}

const keepWhere = (log: CookingLog, keep: (key: string) => boolean): CookingLog =>
  Object.fromEntries(Object.entries(log).filter(([key]) => keep(key)))

export const forgetMeal = (log: CookingLog, key: string) => keepWhere(log, (k) => k !== key)

export const keepDay = (log: CookingLog, today: string) => keepWhere(log, (key) => key.startsWith(`${today}|`))

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value instanceof Object && !Array.isArray(value)

const isStepList = (value: unknown) =>
  Array.isArray(value) && value.every((index) => Number.isInteger(index) && index >= 0)

const isMealCooking = (value: unknown): value is MealCooking =>
  isRecord(value) &&
  (value.open === null || typeof value.open === 'string') &&
  isRecord(value.done) &&
  Object.values(value.done).every(isStepList)

export function readCookingLog(raw: string | null): CookingLog {
  try {
    const value: unknown = JSON.parse(raw ?? '')
    return isRecord(value) && Object.values(value).every(isMealCooking) ? (value as CookingLog) : {}
  } catch {
    return {}
  }
}

const HEAD_CHEFS: readonly FormId[] = WAYS.flatMap((way) => MOODS.map((mood) => `head-${way}-${mood}` as const))

export const guestChef = (planId: string): FormId =>
  HEAD_CHEFS[[...planId].reduce((sum, char) => sum + char.codePointAt(0)!, 0) % HEAD_CHEFS.length]!
