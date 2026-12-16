import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { inviteSql, q } from '../../../../scripts/create-household.ts'

const invite = await inviteSql(q('hh_demo'))
mkdirSync('.wrangler', { recursive: true })
writeFileSync('.wrangler/verify-invite.sql', `${invite.line}\n`)
const run = spawnSync('pnpm', ['exec', 'wrangler', 'd1', 'execute', 'DB', '--local', '--file', '.wrangler/verify-invite.sql'], {
  stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
})
if (run.status !== 0) process.exit(run.status ?? 1)
console.log(`/join?t=${invite.token}`)
