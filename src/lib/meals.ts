import { daysBetween } from './dates'
import type { MealSlot } from './meal-slots'
import type { Permission } from './members'
import { ASK_DAYS } from './plans'

export type MealKey = { date: string; meal: MealSlot }

export const sameMeal = (a: MealKey, b: MealKey) => a.date === b.date && a.meal === b.meal

export type MealStatus = 'later' | 'open' | 'eating'

export function mealStatus(date: string, started: boolean, today: string): MealStatus {
  if (started) return 'eating'
  return date > today ? 'later' : 'open'
}

const OK: Permission = { ok: true }

export function canStartMeal(date: string, started: boolean, today: string): Permission {
  if (date > today) return { ok: false, status: 409, error: '明日からの食事は、その日になってから記録します' }
  if (started) return { ok: false, status: 409, error: 'この食事はもういただきますしてあります' }
  return OK
}

export function canFinishMeal(started: boolean, active: boolean): Permission {
  if (!started) return { ok: false, status: 409, error: 'まだいただきますしていません' }
  if (!active) return { ok: false, status: 403, error: '外したメンバーは送れません' }
  return OK
}

export function finishProgress(activeMemberIds: string[], finishedBy: string[]) {
  const done = activeMemberIds.filter((id) => finishedBy.includes(id))
  return { done, remaining: activeMemberIds.length - done.length }
}

const askable = (date: string, today: string) => date < today && daysBetween(date, today) <= ASK_DAYS

export function mealsToAsk<P extends { plannedOn: string; meal: MealSlot; outcome: string | null }>(
  plans: P[],
  started: MealKey[],
  today: string,
): (MealKey & { plans: P[] })[] {
  const groups: (MealKey & { plans: P[] })[] = []
  for (const plan of plans) {
    const key = { date: plan.plannedOn, meal: plan.meal }
    if (plan.outcome !== null || !askable(key.date, today) || started.some((m) => sameMeal(m, key))) continue
    const group = groups.find((g) => sameMeal(g, key))
    if (group) group.plans.push(plan)
    else groups.push({ ...key, plans: [plan] })
  }
  return groups.sort((a, b) => b.date.localeCompare(a.date))
}

export function mealsToFinish<M extends MealKey & { finishedBy: string[] }>(
  meals: M[],
  memberId: string,
  today: string,
): M[] {
  return meals
    .filter((m) => askable(m.date, today) && !m.finishedBy.includes(memberId))
    .sort((a, b) => b.date.localeCompare(a.date))
}

export type PlanFate = { planId: string; fate: 'cooked' } | { planId: string; fate: 'move'; to: string } | { planId: string; fate: 'stop' }

export function coversPlans(openPlanIds: string[], fates: PlanFate[]): boolean {
  const given = fates.map((f) => f.planId)
  return given.length === openPlanIds.length && openPlanIds.every((id) => given.includes(id))
}
