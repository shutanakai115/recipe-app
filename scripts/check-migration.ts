// 0009 のあとのマイグレーションを、本番の形をまねた手元のデータで試す。
//   pnpm db:check-migration
// .wrangler/migcheck に別の local D1 を作り、0009 までを流して scripts/migration-check/*-0009.sql を入れ、
// 中身を before.json に書き出す。残りのマイグレーションを流して after.json に書き出し、
// scripts/migration-check/compare.test.ts で移す前と後を比べる。いつもの .wrangler/state には触らない
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const LAST_BEFORE = 9
const dir = resolve('.wrangler/migcheck')
const migrations = resolve(dir, 'migrations')
const config = resolve(dir, 'wrangler.jsonc')
const state = resolve(dir, 'state')

function run(cmd: string, args: string[]) {
  const result = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout)
    process.exit(result.status ?? 1)
  }
  return result.stdout
}

const wrangler = (args: string[]) =>
  run('pnpm', ['exec', 'wrangler', 'd1', ...args, '-c', config, '--local', '--persist-to', state])

const files = readdirSync('drizzle').filter((f) => f.endsWith('.sql')).sort()
const copy = (keep: (n: number) => boolean) => {
  for (const f of files) if (keep(Number(f.slice(0, 4)))) cpSync(`drizzle/${f}`, resolve(migrations, f))
}

function dump(file: string) {
  const out = wrangler([
    'execute',
    'DB',
    '--json',
    '--command',
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations' ORDER BY name",
  ])
  const [{ results }] = JSON.parse(out) as [{ results: { name: string }[] }]
  const tables: Record<string, unknown[]> = {}
  for (const { name } of results) {
    const rows = JSON.parse(wrangler(['execute', 'DB', '--json', '--command', `SELECT * FROM "${name}"`])) as [
      { results: unknown[] },
    ]
    tables[name] = rows[0].results
  }
  writeFileSync(resolve(dir, file), `${JSON.stringify({ tables }, null, 1)}\n`)
  console.log(`${file}: ${Object.entries(tables).map(([t, rows]) => `${t} ${rows.length}`).join(' / ')}`)
}

rmSync(dir, { recursive: true, force: true })
mkdirSync(migrations, { recursive: true })
writeFileSync(
  config,
  JSON.stringify({
    name: 'jisui-log-migcheck',
    compatibility_date: '2026-11-01',
    d1_databases: [{ binding: 'DB', database_name: 'jisui-log', database_id: 'migcheck', migrations_dir: migrations }],
  }),
)

copy((n) => n <= LAST_BEFORE)
wrangler(['migrations', 'apply', 'DB'])
for (const fixture of ['seed-0009.sql', 'prod-shape-0009.sql']) {
  wrangler(['execute', 'DB', '--file', `scripts/migration-check/${fixture}`])
}
dump('before.json')

copy((n) => n > LAST_BEFORE)
console.log(wrangler(['migrations', 'apply', 'DB']).split('\n').filter((l) => l.includes('.sql')).join('\n'))
dump('after.json')

const compare = spawnSync('pnpm', ['exec', 'vitest', 'run', '--config', 'scripts/migration-check/vitest.config.ts'], {
  stdio: 'inherit',
})
process.exit(compare.status ?? 1)
