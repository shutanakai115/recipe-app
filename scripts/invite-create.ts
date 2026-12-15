import { parseArgs } from 'node:util'
import { formatInviteCode } from '../src/lib/auth.ts'
import { d1Exec } from './cf.ts'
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

d1Exec(values.local ? '--local' : '--remote', [...household.lines, invite.line].join('\n'))

console.log(`
家「${values.household}」の招待を作りました(${new Date(invite.expiresAt).toLocaleString('ja-JP')} まで、1回だけ)
  リンク: ${origin.replace(/\/$/, '')}/join?t=${invite.token}
  コード: ${formatInviteCode(invite.code)}`)
