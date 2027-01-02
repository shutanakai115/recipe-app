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
import { todayInJapan } from '~/lib/today'

export type Auth = { sessionId: string; householdId: string; memberId: string; ownerId: string | null; dayStart: number }

export type AppEnv = { Variables: { auth: Auth } }

const cookieOptions = (c: Context) => ({ secure: new URL(c.req.url).protocol === 'https:' })

export const setSessionCookie = (c: Context, token: string) =>
  c.header('Set-Cookie', sessionCookie(token, cookieOptions(c)))

export const clearSessionCookie = (c: Context) =>
  c.header('Set-Cookie', clearedSessionCookie(cookieOptions(c)))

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
      dayStart: households.dayStart,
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
  const { lastUsedAt: _, ...auth } = row
  return auth
}

export const houseToday = (c: Context<AppEnv>) => todayInJapan(c.var.auth.dayStart)

export const UNAUTHORIZED = '招待リンクから開いてください'

export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const auth = await readSession(c)
  if (!auth) {
    if (getCookie(c, SESSION_COOKIE)) clearSessionCookie(c)
    return c.json({ ok: false as const, error: UNAUTHORIZED }, 401)
  }
  c.set('auth', auth)
  await next()
})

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

export const deny = (c: Context, permission: Extract<Permission, { ok: false }>) =>
  fail(c, permission.status, permission.error)
