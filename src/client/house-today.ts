import { type MealSlot, mealSlotAt } from '~/lib/meal-slots'
import { DEFAULT_DAY_START, localToday, parseDayStart } from '~/lib/today'

const STORAGE_KEY = 'jisui-day-start'

function load(): number {
  try {
    const saved = parseDayStart(Number(localStorage.getItem(STORAGE_KEY) ?? DEFAULT_DAY_START))
    return saved.ok ? saved.value : DEFAULT_DAY_START
  } catch {
    return DEFAULT_DAY_START
  }
}

let dayStart = load()

export const houseToday = () => localToday(dayStart)

export const mealSlotNow = (): MealSlot => mealSlotAt(new Date().getHours(), dayStart)

export function rememberDayStart(raw: unknown) {
  const next = parseDayStart(raw)
  if (!next.ok) return
  dayStart = next.value
  try {
    localStorage.setItem(STORAGE_KEY, String(next.value))
  } catch {
  }
}
