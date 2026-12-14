// 前の版の材料(「豚バラ肉 200g」のような1行の文字)を、名前・量・単位に分けた形に書き直す。
// 分けるのは画面と同じ関数(src/lib/ingredients.ts の readIngredients)で、分けられない行は名前だけで残す。
// もう分けてある料理は変わらないので、何度流しても同じ結果になる。
//   pnpm db:ingredients:local
//   pnpm db:ingredients:remote
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { readIngredients } from '../src/lib/ingredients.ts'
import { q } from './create-household.ts'

const { values } = parseArgs({
  options: {
    local: { type: 'boolean', default: false },
    remote: { type: 'boolean', default: false },
  },
})
if (values.local === values.remote) {
  console.error('使い方: node scripts/migrate-ingredients.ts (--local | --remote)')
  process.exit(1)
}
const target = values.local ? '--local' : '--remote'

function wrangler(args: string[]) {
  const run = spawnSync('pnpm', ['exec', 'wrangler', 'd1', 'execute', 'DB', target, ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (run.status !== 0) {
    console.error(run.stderr || run.stdout)
    process.exit(run.status ?? 1)
  }
  return run.stdout
}

const out = wrangler(['--json', '--command', 'SELECT id, name, ingredients FROM dishes'])
const [result] = JSON.parse(out) as [{ results: { id: string; name: string; ingredients: string }[] }]

const updates: string[] = []
for (const dish of result.results) {
  const next = JSON.stringify(readIngredients(dish.ingredients))
  if (next === dish.ingredients) continue
  updates.push(`UPDATE dishes SET ingredients = ${q(next)} WHERE id = ${q(dish.id)};`)
  console.log(`${dish.name}: ${dish.ingredients} → ${next}`)
}

if (updates.length === 0) {
  console.log('書き直す料理はありませんでした')
  process.exit(0)
}
mkdirSync('.wrangler', { recursive: true })
writeFileSync('.wrangler/ingredients.sql', `${updates.join('\n')}\n`)
wrangler(['--file', '.wrangler/ingredients.sql'])
console.log(`${updates.length}件の料理の材料を書き直しました`)
