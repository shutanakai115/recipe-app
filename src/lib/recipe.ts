import { type Ingredient, roundAmount, scaleAmount } from './ingredients'

export function scaleIngredients(ingredients: Ingredient[], planServings: number, dishServings: number): Ingredient[] {
  if (planServings === dishServings) return ingredients
  return ingredients.map((item) => {
    const amount = scaleAmount(item.amount, planServings, dishServings)
    return { ...item, amount: amount === null ? null : roundAmount(amount, item.unit) }
  })
}

export const IMPRESSIONS_SHOWN = 2

type WithImpression = {
  cookedOn: string
  reactions: unknown[]
  comments: unknown[]
  comment: string | null
}

export function impressionLogs<L extends WithImpression>(logs: L[]): L[] {
  return logs
    .filter((l) => l.reactions.length > 0 || l.comments.length > 0 || l.comment)
    .sort((a, b) => b.cookedOn.localeCompare(a.cookedOn))
}

export const visibleImpressions = <L>(logs: L[], expanded: boolean): L[] =>
  expanded ? logs : logs.slice(0, IMPRESSIONS_SHOWN)
