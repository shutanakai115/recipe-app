import { INVITE_TTL_MS, hashToken, inviteCodeFromToken, newToken } from '../src/lib/auth.ts'
import { MAX_MEMBERS } from '../src/lib/members.ts'
import { DEFAULT_TAGS, TAG_KINDS } from '../src/lib/tags.ts'

export function q(value: string | number | null): string {
  if (value === null) return 'NULL'
  if (typeof value === 'number') return String(value)
  return `'${value.replace(/'/g, "''")}'`
}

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
    ...defaultTagsSql(q(newId), `${householdId} = ${q(newId)}`),
  ]
  return { lines, householdId }
}

export function defaultTagsSql(householdId: string, when = '1') {
  return TAG_KINDS.flatMap((kind) => DEFAULT_TAGS[kind].map(({ key, name }) => ({ kind, key, name }))).map(
    ({ kind, key, name }) =>
      `INSERT INTO tags (id, household_id, kind, name, key) SELECT ${q(crypto.randomUUID())}, ${householdId}, ${q(kind)}, ${q(name)}, ${q(key)} WHERE ${when};`,
  )
}

export async function inviteSql(householdId: string, now = Date.now()) {
  const token = newToken()
  const code = await inviteCodeFromToken(token)
  const expiresAt = now + INVITE_TTL_MS
  const line = `INSERT INTO invites (id, household_id, token_hash, code_hash, created_by_session_id, created_at, expires_at) VALUES (${q(crypto.randomUUID())}, ${householdId}, ${q(await hashToken(token))}, ${q(await hashToken(code))}, NULL, ${now}, ${expiresAt});`
  return { line, token, code, expiresAt }
}
