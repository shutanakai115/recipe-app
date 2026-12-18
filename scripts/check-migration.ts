import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MIGRATIONS_DIR, d1Exec, d1Migrate, d1Select } from './cf.ts'

const LAST_BEFORE = 9
const LAST_BEFORE_RATINGS = 19
const dir = resolve('.cloudflare/migcheck')
const migrations = resolve(dir, 'migrations')
const state = resolve(dir, 'state')

const select = <Row>(sql: string) => d1Select<Row>('--local', sql, state)

const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()
const copy = (keep: (n: number) => boolean) => {
  for (const f of files) if (keep(Number(f.slice(0, 4)))) cpSync(`${MIGRATIONS_DIR}/${f}`, resolve(migrations, f))
}

function dump(file: string) {
  const results = select<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations' ORDER BY name",
  )
  const tables: Record<string, unknown[]> = {}
  for (const { name } of results) tables[name] = select(`SELECT * FROM "${name}"`)
  writeFileSync(resolve(dir, file), `${JSON.stringify({ tables }, null, 1)}\n`)
  console.log(`${file}: ${Object.entries(tables).map(([t, rows]) => `${t} ${rows.length}`).join(' / ')}`)
}

rmSync(dir, { recursive: true, force: true })
mkdirSync(migrations, { recursive: true })
copy((n) => n <= LAST_BEFORE)
d1Migrate('--local', migrations, state)
for (const fixture of ['seed-0009.sql', 'prod-shape-0009.sql']) {
  d1Exec('--local', readFileSync(`scripts/migration-check/${fixture}`, 'utf8'), state)
}
dump('before.json')

const migrate = () => {
  const applied = JSON.parse(d1Migrate('--local', migrations, state)) as { name: string }[]
  console.log(applied.map((m) => m.name).join('\n'))
}

copy((n) => n > LAST_BEFORE && n <= LAST_BEFORE_RATINGS)
migrate()
d1Exec('--local', readFileSync('scripts/migration-check/reactions-0019.sql', 'utf8'), state)
dump('before-ratings.json')

copy((n) => n > LAST_BEFORE_RATINGS)
migrate()
dump('after.json')

const compare = spawnSync('pnpm', ['exec', 'vitest', 'run', '--config', 'scripts/migration-check/vitest.config.ts'], {
  stdio: 'inherit',
})
process.exit(compare.status ?? 1)
