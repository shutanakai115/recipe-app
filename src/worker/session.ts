import { and, eq, isNull } from 'drizzle-orm'
import type { Context, MiddlewareHandler } from 'hono'
import { getCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { households, sessions } from '~/db/schema'
import {
  SESSION_COOKIE,
  clearedSessionCookie,
  hashToken,
  isToken,
  sessionCookie,
  shouldTouchSession,
} from '~/lib/auth'
import type { Validation } from '~/lib/log-input'
import type { Permission } from '~/lib/members'

// ownerId は家の持ち主の member id(src/lib/members.ts の Viewer の形で権限を判定する)
export type Auth = { sessionId: string; householdId: string; memberId: string; ownerId: string | null }

export type AppEnv = { Variables: { auth: Auth } }

const cookieOptions = (c: Context) => ({ secure: new URL(c.req.url).protocol === 'https:' })

export const setSessionCookie = (c: Context, token: string) =>
  c.header('Set-Cookie', sessionCookie(token, cookieOptions(c)))

export const clearSessionCookie = (c: Context) =>
  c.header('Set-Cookie', clearedSessionCookie(cookieOptions(c)))

// Cookie の token から、ログアウトさせていない端末を探す。間引いて last_used_at を書き、Cookie の期限も延ばす
export async function readSession(c: Context): Promise<Auth | null> {
  const token = getCookie(c, SESSION_COOKIE)
  if (!isToken(token)) return null
  const db = getDb()
  const [row] = await db
    .select({
      sessionId: sessions.id,
      householdId: sessions.householdId,
      memberId: sessions.memberId,
      ownerId: households.ownerMemberId,
      lastUsedAt: sessions.lastUsedAt,
    })
    .from(sessions)
    .innerJoin(households, eq(households.id, sessions.householdId))
    .where(and(eq(sessions.tokenHash, await hashToken(token)), isNull(sessions.revokedAt)))
  if (!row) return null
  const now = Date.now()
  if (shouldTouchSession(row.lastUsedAt, now)) {
    await db.update(sessions).set({ lastUsedAt: now }).where(eq(sessions.id, row.sessionId))
    setSessionCookie(c, token)
  }
  return { sessionId: row.sessionId, householdId: row.householdId, memberId: row.memberId, ownerId: row.ownerId }
}

export const UNAUTHORIZED = '招待リンクから開いてください'

// 家のデータに触る API は必ずこれを通す。handler は c.var.auth.householdId で行を絞る
export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const auth = await readSession(c)
  if (!auth) {
    if (getCookie(c, SESSION_COOKIE)) clearSessionCookie(c)
    return c.json({ ok: false as const, error: UNAUTHORIZED }, 401)
  }
  c.set('auth', auth)
  await next()
})

// 入力の検証は API の境界でだけ行う。通った値は handler で c.req.valid('json') として読む。
// In は画面から送る形(型付きクライアントの引数になる)、Out は検証を通ったあとの形
export function jsonBody<In, Out>(
  parse: (raw: unknown) => Validation<Out>,
  statusOf: (error: string) => 400 | 404 = () => 400,
) {
  const handler = validator('json', (value, c) => {
    const result = parse(value)
    if (result.ok) return result.value
    return c.json({ ok: false as const, error: result.error }, statusOf(result.error))
  })
  return handler as unknown as MiddlewareHandler<
    AppEnv,
    string,
    { in: { json: In }; out: { json: Out } }
  >
}

export const fail = (c: Context, status: 400 | 403 | 404 | 409, error: string) =>
  c.json({ ok: false as const, error }, status)

// 権限の判定で断られたら、その理由と status で返す
export const deny = (c: Context, permission: Extract<Permission, { ok: false }>) =>
  fail(c, permission.status, permission.error)
