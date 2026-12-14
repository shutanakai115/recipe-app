// 本番用の家とメンバーを作る SQL を .wrangler/household.sql に書き出す。
// 合言葉はシェルの履歴に残らないよう、引数ではなく環境変数で渡す。
//   HOUSEHOLD_PASSPHRASE='...' node scripts/create-household.ts わが家 わたし パートナー
import { mkdirSync, writeFileSync } from 'node:fs'
import { hashPassphrase } from '../src/lib/auth-crypto.ts'
import { MAX_MEMBERS } from '../src/lib/members.ts'

const [name, ...memberNames] = process.argv.slice(2)
const passphrase = process.env.HOUSEHOLD_PASSPHRASE
if (!name || memberNames.length === 0 || !passphrase) {
  console.error(
    "使い方: HOUSEHOLD_PASSPHRASE='合言葉' node scripts/create-household.ts <家の名前> <メンバー名>...",
  )
  process.exit(1)
}
if (memberNames.length > MAX_MEMBERS) {
  console.error(`メンバーは${MAX_MEMBERS}人までです`)
  process.exit(1)
}

const q = (value: string) => `'${value.replace(/'/g, "''")}'`
const householdId = crypto.randomUUID()
const now = Date.now()
const lines = [
  `INSERT INTO households (id, name, passphrase_hash, created_at) VALUES (${q(householdId)}, ${q(name)}, ${q(await hashPassphrase(passphrase))}, ${now});`,
  ...memberNames.map(
    (member, i) =>
      `INSERT INTO members (id, household_id, name, sort_order, created_at) VALUES (${q(crypto.randomUUID())}, ${q(householdId)}, ${q(member)}, ${i}, ${now});`,
  ),
]

mkdirSync('.wrangler', { recursive: true })
writeFileSync('.wrangler/household.sql', `${lines.join('\n')}\n`)
console.log(`.wrangler/household.sql: 家「${name}」・メンバー${memberNames.length}人`)
