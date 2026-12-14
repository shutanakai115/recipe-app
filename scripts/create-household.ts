// 家・メンバー・招待を作る SQL を組み立てる。seed.ts と invite-create.ts から使う。
// D1 に流すのは wrangler d1 execute なので、ここでは SQL の文字列だけを作る
import { INVITE_TTL_MS, hashToken, inviteCodeFromToken, newToken } from '../src/lib/auth.ts'
import { MAX_MEMBERS } from '../src/lib/members.ts'

export function q(value: string | number | null): string {
  if (value === null) return 'NULL'
  if (typeof value === 'number') return String(value)
  return `'${value.replace(/'/g, "''")}'`
}

// 同じ名前の家が無いときだけ家とメンバーを作る。同じ名前の家が複数あれば、一番古い家を使う
export function householdSql(name: string, memberNames: string[], now = Date.now()) {
  if (memberNames.length > MAX_MEMBERS) throw new Error(`メンバーは${MAX_MEMBERS}人までです`)
  const newId = crypto.randomUUID()
  const householdId = `(SELECT id FROM households WHERE name = ${q(name)} ORDER BY created_at, id LIMIT 1)`
  const lines = [
    `INSERT INTO households (id, name, created_at) SELECT ${q(newId)}, ${q(name)}, ${now} WHERE NOT EXISTS (SELECT 1 FROM households WHERE name = ${q(name)});`,
    ...memberNames.map(
      (member, i) =>
        `INSERT INTO members (id, household_id, name, sort_order, created_at) SELECT ${q(crypto.randomUUID())}, ${q(newId)}, ${q(member)}, 0, ${now + i} WHERE ${householdId} = ${q(newId)};`,
    ),
  ]
  return { lines, householdId }
}

// 招待を1つ作る。householdId は家の id か、id を返す SQL の式
export async function inviteSql(householdId: string, now = Date.now()) {
  const token = newToken()
  const code = await inviteCodeFromToken(token)
  const expiresAt = now + INVITE_TTL_MS
  const line = `INSERT INTO invites (id, household_id, token_hash, code_hash, created_by_session_id, created_at, expires_at) VALUES (${q(crypto.randomUUID())}, ${householdId}, ${q(await hashToken(token))}, ${q(await hashToken(code))}, NULL, ${now}, ${expiresAt});`
  return { line, token, code, expiresAt }
}
