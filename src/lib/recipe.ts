import { type Ingredient, roundAmount, scaleAmount } from './ingredients'

// レシピのシートの材料。予定の人数に合わせて量を直し、買い物リストと同じ刻みで丸める。人数が同じならそのまま
export function scaleIngredients(ingredients: Ingredient[], planServings: number, dishServings: number): Ingredient[] {
  if (planServings === dishServings) return ingredients
  return ingredients.map((item) => {
    const amount = scaleAmount(item.amount, planServings, dishServings)
    return { ...item, amount: amount === null ? null : roundAmount(amount, item.unit) }
  })
}

// レシピのシートの「前回までの感想」。初めに出す回数
export const IMPRESSIONS_SHOWN = 2

type WithImpression = {
  cookedOn: string
  reactions: unknown[]
  comments: unknown[]
  comment: string | null
}

// 感想(反応・コメント・前の版のコメント)の付いた回だけを、新しい日の順に
export function impressionLogs<L extends WithImpression>(logs: L[]): L[] {
  return logs
    .filter((l) => l.reactions.length > 0 || l.comments.length > 0 || l.comment)
    .sort((a, b) => b.cookedOn.localeCompare(a.cookedOn))
}

// 出す回。閉じているときは新しい2回分、「もっと見る」で開くと全部
export const visibleImpressions = <L>(logs: L[], expanded: boolean): L[] =>
  expanded ? logs : logs.slice(0, IMPRESSIONS_SHOWN)
