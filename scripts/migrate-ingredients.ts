import { readIngredients } from '../src/lib/ingredients.ts'
import { d1Exec, d1Select, targetFromArgs } from './cf.ts'
import { q } from './create-household.ts'

const target = targetFromArgs('使い方: node scripts/migrate-ingredients.ts (--local | --remote)')
const dishes = d1Select<{ id: string; name: string; ingredients: string }>(
  target,
  'SELECT id, name, ingredients FROM dishes',
)

const updates: string[] = []
for (const dish of dishes) {
  const next = JSON.stringify(readIngredients(dish.ingredients))
  if (next === dish.ingredients) continue
  updates.push(`UPDATE dishes SET ingredients = ${q(next)} WHERE id = ${q(dish.id)};`)
  console.log(`${dish.name}: ${dish.ingredients} → ${next}`)
}

if (updates.length === 0) {
  console.log('書き直す料理はありませんでした')
  process.exit(0)
}
d1Exec(target, updates.join('\n'))
console.log(`${updates.length}件の料理の材料を書き直しました`)
