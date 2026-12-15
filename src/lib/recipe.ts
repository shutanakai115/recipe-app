import { type Ingredient, roundAmount, scaleAmount } from './ingredients'

// レシピのシートの材料。予定の人数に合わせて量を直し、買い物リストと同じ刻みで丸める。人数が同じならそのまま
export function scaleIngredients(ingredients: Ingredient[], planServings: number, dishServings: number): Ingredient[] {
  if (planServings === dishServings) return ingredients
  return ingredients.map((item) => {
    const amount = scaleAmount(item.amount, planServings, dishServings)
    return { ...item, amount: amount === null ? null : roundAmount(amount, item.unit) }
  })
}
