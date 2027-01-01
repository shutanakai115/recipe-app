import type { MealSlot } from './meal-slots'
import { type MealKey, sameMeal } from './meals'
import { foldKana } from './search'

export type DishRef = { dishId: string } | { name: string }

export function dishRefOf(text: string, dishes: { id: string; name: string }[]): DishRef | null {
  const name = text.trim()
  if (!name) return null
  const known = dishes.find((d) => d.name === name) ?? dishes.find((d) => foldKana(d.name) === foldKana(name))
  return known ? { dishId: known.id } : { name }
}

type DayPlan = { dishId: string; plannedOn: string; meal: MealSlot; outcome: string | null }
type DayMeal = MealKey & { id: string }
type DayLog = { dishId: string; mealId: string | null }

export type RecordStep<P> =
  | { kind: 'later' }
  | { kind: 'already' }
  | { kind: 'add'; mealId: string }
  | { kind: 'start'; planned: P | null; ask: P[] }

export function recordStep<P extends DayPlan>(
  key: MealKey,
  dishId: string | null,
  day: { meals: DayMeal[]; plans: P[]; logs: DayLog[] },
  today: string,
): RecordStep<P> {
  if (key.date > today) return { kind: 'later' }
  const isDish = (row: { dishId: string }) => row.dishId === dishId
  const meal = day.meals.find((m) => sameMeal(m, key))
  if (meal) {
    return day.logs.some((l) => l.mealId === meal.id && isDish(l)) ? { kind: 'already' } : { kind: 'add', mealId: meal.id }
  }
  const open = day.plans.filter((p) => p.outcome === null && sameMeal({ date: p.plannedOn, meal: p.meal }, key))
  const planned = open.find(isDish) ?? null
  return { kind: 'start', planned, ask: open.filter((p) => p !== planned) }
}
