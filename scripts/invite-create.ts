// 最初の1台を入れるための招待 URL とコードを出す。家が無ければ作る(メンバーは --members で一緒に作れる)。
//   pnpm invite:create --local --household わが家
//   pnpm invite:create --remote --household わが家 --members わたし,パートナー --origin https://jisui-log.example.workers.dev
// メンバーを作らなくても、招待を開いた画面の「新しい人」で足せる
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { formatInviteCode } from '../src/lib/auth.ts'
import { householdSql, inviteSql } from './create-household.ts'

const { values } = parseArgs({
  options: {
    local: { type: 'boolean', default: false },
    remote: { type: 'boolean', default: false },
    household: { type: 'string' },
    members: { type: 'string', default: '' },
    origin: { type: 'string' },
  },
})

const usage =
  '使い方: pnpm invite:create (--local | --remote) --household <家の名前> [--members 名前,名前] [--origin https://…]'
if (values.local === values.remote || !values.household) {
  console.error(usage)
  process.exit(1)
}
const origin = values.origin ?? (values.local ? 'http://localhost:3210' : undefined)
if (!origin) {
  console.error('--remote のときは --origin に本番の URL を渡してください')
  process.exit(1)
}

const memberNames = values.members
  .split(',')
  .map((name) => name.trim())
  .filter(Boolean)
const household = householdSql(values.household, memberNames)
const invite = await inviteSql(household.householdId)

mkdirSync('.wrangler', { recursive: true })
writeFileSync('.wrangler/invite.sql', `${[...household.lines, invite.line].join('\n')}\n`)

const target = values.local ? '--local' : '--remote'
const run = spawnSync('pnpm', ['exec', 'wrangler', 'd1', 'execute', 'DB', target, '--file', '.wrangler/invite.sql'], {
  stdio: 'inherit',
})
if (run.status !== 0) process.exit(run.status ?? 1)

console.log(`
家「${values.household}」の招待を作りました(${new Date(invite.expiresAt).toLocaleString('ja-JP')} まで、1回だけ)
  リンク: ${origin.replace(/\/$/, '')}/join?t=${invite.token}
  コード: ${formatInviteCode(invite.code)}`)
