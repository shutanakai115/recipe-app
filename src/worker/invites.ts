import { eq } from 'drizzle-orm'
import type { Context } from 'hono'
import type { Db } from '~/db/client'
import { inviteCodeAttempts, invites } from '~/db/schema'
import {
  INVITE_TTL_MS,
  type InviteRef,
  codeAttemptWaitMs,
  codeWaitMessage,
  hashToken,
  inviteCodeFromToken,
  isInviteUsable,
  newToken,
  recordCodeFailure,
} from '~/lib/auth'

export type UsableInvite = { id: string; householdId: string }

// 招待を1つ作る。リンクの token とコードを返し、DB にはどちらもハッシュだけを書く
export async function createInvite(
  db: Db,
  householdId: string,
  createdBySessionId: string | null,
  now = Date.now(),
) {
  const token = newToken()
  const code = await inviteCodeFromToken(token)
  const expiresAt = now + INVITE_TTL_MS
  await db.insert(invites).values({
    id: crypto.randomUUID(),
    householdId,
    tokenHash: await hashToken(token),
    codeHash: await hashToken(code),
    createdBySessionId,
    createdAt: now,
    expiresAt,
  })
  return { token, code, expiresAt }
}

// 使える招待だけを返す。期限切れ・使用済み・存在しないは区別しない
export async function findUsableInvite(db: Db, ref: InviteRef, now: number) {
  const where =
    'token' in ref
      ? eq(invites.tokenHash, await hashToken(ref.token))
      : eq(invites.codeHash, await hashToken(ref.code))
  const [row] = await db
    .select({
      id: invites.id,
      householdId: invites.householdId,
      expiresAt: invites.expiresAt,
      usedAt: invites.usedAt,
    })
    .from(invites)
    .where(where)
  return isInviteUsable(row, now) ? { id: row!.id, householdId: row!.householdId } : null
}

export type CodeCheck =
  | { kind: 'ok'; invite: UsableInvite }
  | { kind: 'unusable' }
  | { kind: 'wait'; message: string }

const clientIp = (c: Context) => c.req.header('CF-Connecting-IP') ?? 'local'

// コードでの照合は、接続元の IP ごとに失敗を数え、続けば待たせる。リンクの token は総当たりできないので数えない
export async function checkInvite(db: Db, c: Context, ref: InviteRef): Promise<CodeCheck> {
  const now = Date.now()
  if ('token' in ref) {
    const invite = await findUsableInvite(db, ref, now)
    return invite ? { kind: 'ok', invite } : { kind: 'unusable' }
  }
  const ip = clientIp(c)
  const [attempts] = await db
    .select({ failures: inviteCodeAttempts.failures, lastFailedAt: inviteCodeAttempts.lastFailedAt })
    .from(inviteCodeAttempts)
    .where(eq(inviteCodeAttempts.ip, ip))
  const wait = codeAttemptWaitMs(attempts, now)
  if (wait > 0) return { kind: 'wait', message: codeWaitMessage(wait) }

  const invite = await findUsableInvite(db, ref, now)
  if (invite) {
    if (attempts) await db.delete(inviteCodeAttempts).where(eq(inviteCodeAttempts.ip, ip))
    return { kind: 'ok', invite }
  }
  const next = recordCodeFailure(attempts, now)
  await db
    .insert(inviteCodeAttempts)
    .values({ ip, ...next })
    .onConflictDoUpdate({ target: inviteCodeAttempts.ip, set: next })
  return { kind: 'unusable' }
}
