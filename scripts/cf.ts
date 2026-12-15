import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import config from '../cloudflare.config.ts'

function required(value: string | undefined, field: string): string {
  if (!value) throw new Error(`cloudflare.config.ts の ${field} が空です`)
  return value
}

export const DB_ID = required(config.worker.env.DB.id, 'worker.env.DB.id')
export const PHOTOS_BUCKET = required(config.worker.env.PHOTOS.name, 'worker.env.PHOTOS.name')
export const MIGRATIONS_DIR = 'drizzle'

export type Target = '--local' | '--remote'

export function targetFromArgs(usage: string): Target {
  const { values } = parseArgs({
    options: { local: { type: 'boolean', default: false }, remote: { type: 'boolean', default: false } },
    strict: false,
  })
  if (values.local === values.remote) {
    console.error(usage)
    process.exit(1)
  }
  return values.local ? '--local' : '--remote'
}

export function cf(args: string[]): string {
  const run = spawnSync('pnpm', ['exec', 'cf', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (run.status !== 0) {
    console.error(run.stderr || run.stdout)
    process.exit(run.status ?? 1)
  }
  return run.stdout
}

const where = (target: Target, persistTo?: string) =>
  target === '--local' ? ['--local', ...(persistTo ? ['--persist-to', persistTo] : [])] : []

export function d1Exec(target: Target, sql: string, persistTo?: string): void {
  cf(['d1', 'raw', DB_ID, ...where(target, persistTo), '--sql', sql])
}

export function d1Select<Row>(target: Target, sql: string, persistTo?: string): Row[] {
  const [result] = JSON.parse(cf(['d1', 'raw', DB_ID, ...where(target, persistTo), '--sql', sql])) as [
    { results: { columns: string[]; rows: unknown[][] } },
  ]
  const { columns, rows } = result.results
  return rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])) as Row)
}

export function d1Migrate(target: Target, dir = MIGRATIONS_DIR, persistTo?: string): string {
  return cf(['d1', 'migrations', 'apply', DB_ID, ...where(target, persistTo), '--dir', dir])
}

export function r2Put(target: Target, key: string, file: string, contentType: string): void {
  cf(['r2', 'objects', 'put', key, ...where(target), '--bucket-name', PHOTOS_BUCKET, '--file', file, '--content-type', contentType])
}
