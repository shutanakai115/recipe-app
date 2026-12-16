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

export function parseMealSlot(raw: unknown): Validation<MealSlot> {
  const slot = MEAL_SLOTS.find((s) => s === raw)
  return slot ? { ok: true, value: slot } : { ok: false, error: '時間を選んでください' }
}
