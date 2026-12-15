import { daysBetween } from './dates'
import type { Permission } from './members'
import { ASK_DAYS } from './plans'

// いただきます・ごちそうさまの決まり。単位は食事(その日の、時間のタグ1つ。0015 で夕食にできなかった前の版の食事だけ null がありうる)
export type MealKey = { date: string; mealTagId: string | null }

export const sameMeal = (a: MealKey, b: MealKey) => a.date === b.date && a.mealTagId === b.mealTagId

// 食事の今。later は明日以降(まだ作れないので何も聞かない)、open はいただきますを待っている、eating はいただきますのあと
export type MealStatus = 'later' | 'open' | 'eating'

export function mealStatus(date: string, started: boolean, today: string): MealStatus {
  if (started) return 'eating'
  return date > today ? 'later' : 'open'
}

const OK: Permission = { ok: true }

// いただきます。今日までの食事で、まだ誰も押していなければ、家の誰か1人が押す
export function canStartMeal(date: string, started: boolean, today: string): Permission {
  if (date > today) return { ok: false, status: 409, error: '明日からの食事は、その日になってから記録します' }
  if (started) return { ok: false, status: 409, error: 'この食事はもういただきますしてあります' }
  return OK
}

// ごちそうさま。いただきますのあとに、外していないメンバーが自分の端末から自分の分を送る
export function canFinishMeal(started: boolean, active: boolean): Permission {
  if (!started) return { ok: false, status: 409, error: 'まだいただきますしていません' }
  if (!active) return { ok: false, status: 403, error: '外したメンバーは送れません' }
  return OK
}

// ごちそうさまを送った人(外していないメンバーの順)と、まだの人数
export function finishProgress(activeMemberIds: string[], finishedBy: string[]) {
  const done = activeMemberIds.filter((id) => finishedBy.includes(id))
  return { done, remaining: activeMemberIds.length - done.length }
}

const askable = (date: string, today: string) => date < today && daysBetween(date, today) <= ASK_DAYS

// 次の日から聞く、いただきますを押さなかった食事。状態の付いていない予定を食事ごとにまとめる。新しい日の順
export function mealsToAsk<P extends { plannedOn: string; mealTagId: string | null; outcome: string | null }>(
  plans: P[],
  started: MealKey[],
  today: string,
): (MealKey & { plans: P[] })[] {
  const groups: (MealKey & { plans: P[] })[] = []
  for (const plan of plans) {
    const key = { date: plan.plannedOn, mealTagId: plan.mealTagId }
    if (plan.outcome !== null || !askable(key.date, today) || started.some((m) => sameMeal(m, key))) continue
    const group = groups.find((g) => sameMeal(g, key))
    if (group) group.plans.push(plan)
    else groups.push({ ...key, plans: [plan] })
  }
  return groups.sort((a, b) => b.date.localeCompare(a.date))
}

// 次の日から、ごちそうさまを送っていない人に、その人の分だけ出す食事。相手が送ったかどうかは見ない。新しい日の順
export function mealsToFinish<M extends MealKey & { finishedBy: string[] }>(
  meals: M[],
  memberId: string,
  today: string,
): M[] {
  return meals
    .filter((m) => askable(m.date, today) && !m.finishedBy.includes(memberId))
    .sort((a, b) => b.date.localeCompare(a.date))
}

// いただきますのシートで、食事の予定をどう分けたか。印を付けた予定は作った、外した予定は別の日にずらすかやめる
export type PlanFate = { planId: string; fate: 'cooked' } | { planId: string; fate: 'move'; to: string } | { planId: string; fate: 'stop' }

// 食事のまだ決まっていない予定が、どれもちょうど1回ずつ分けられているか
export function coversPlans(openPlanIds: string[], fates: PlanFate[]): boolean {
  const given = fates.map((f) => f.planId)
  return given.length === openPlanIds.length && openPlanIds.every((id) => given.includes(id))
}
