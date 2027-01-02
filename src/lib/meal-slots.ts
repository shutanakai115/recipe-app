import type { Validation } from './log-input'

export const MEAL_SLOTS = ['breakfast', 'lunch', 'snack', 'dinner', 'late'] as const
export type MealSlot = (typeof MEAL_SLOTS)[number]

export const MEAL_SLOT_NAMES: Record<MealSlot, string> = {
  breakfast: '朝食',
  lunch: '昼食',
  snack: '間食',
  dinner: '夕食',
  late: '夜食',
}

export const DEFAULT_MEAL_SLOT: MealSlot = 'dinner'

const LUNCH_FROM = 10
const DINNER_FROM = 15
const LATE_FROM = 22

export function mealSlotAt(hour: number, dayStart: number): MealSlot {
  if (hour < dayStart || hour >= LATE_FROM) return 'late'
  if (hour < LUNCH_FROM) return 'breakfast'
  return hour < DINNER_FROM ? 'lunch' : 'dinner'
}

export function parseMealSlot(raw: unknown): Validation<MealSlot> {
  const slot = MEAL_SLOTS.find((s) => s === raw)
  return slot ? { ok: true, value: slot } : { ok: false, error: '時間を選んでください' }
}
