import { createSignal } from 'solid-js'
import { type CookingLog, cookingKey, forgetMeal, keepDay, readCookingLog } from '~/lib/cooking'
import type { MealSlot } from '~/lib/meal-slots'
import { houseToday } from './house-today'

const STORAGE_KEY = 'jisui-cooking'

function load(): CookingLog {
  try {
    return readCookingLog(localStorage.getItem(STORAGE_KEY))
  } catch {
    return {}
  }
}

let log = load()
const [cookingLog, setCookingLog] = createSignal<CookingLog>(log)
export { cookingLog }

export function changeCookingLog(change: (log: CookingLog) => CookingLog) {
  log = keepDay(change(log), houseToday())
  setCookingLog(log)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(log))
  } catch {
  }
}

export const forgetCooking = (date: string, meal: MealSlot) =>
  changeCookingLog((current) => forgetMeal(current, cookingKey(date, meal)))
