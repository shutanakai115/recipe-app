import { and, asc, desc, eq, isNull } from 'drizzle-orm'
import { Hono } from 'hono'
import { getDb } from '~/db/client'
import { households, members, sessions } from '~/db/schema'
import { formatInviteCode } from '~/lib/auth'
import { canRevokeSession } from '~/lib/members'
import { createInvite } from '../invites'
import { listMembers } from '../queries'
import { type AppEnv, clearSessionCookie, deny, fail, requireSession } from '../session'

export const meRoutes = new Hono<AppEnv>().use(requireSession).get('/', async (c) => {
  const { householdId, sessionId, memberId } = c.var.auth
  const db = getDb()
  const [[household], memberList] = await Promise.all([
    db
      .select({
        id: households.id,
        name: households.name,
        ownerMemberId: households.ownerMemberId,
        dayStart: households.dayStart,
      })
      .from(households)
      .where(eq(households.id, householdId)),
    listMembers(db, householdId),
  ])
  return c.json({ household: household!, session: { id: sessionId, memberId }, members: memberList }, 200)
})

export const sessionRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/', async (c) => {
    const { householdId, sessionId } = c.var.auth
    const rows = await getDb()
      .select({
        id: sessions.id,
        name: sessions.name,
        memberId: sessions.memberId,
        memberName: members.name,
        createdAt: sessions.createdAt,
        lastUsedAt: sessions.lastUsedAt,
      })
      .from(sessions)
      .innerJoin(members, eq(members.id, sessions.memberId))
      .where(and(eq(sessions.householdId, householdId), isNull(sessions.revokedAt)))
      .orderBy(desc(sessions.lastUsedAt), asc(sessions.createdAt))
    return c.json(rows.map((row) => ({ ...row, current: row.id === sessionId })), 200)
  })
  .delete('/:id', async (c) => {
    const { householdId, sessionId } = c.var.auth
    const id = c.req.param('id')
    const permission = canRevokeSession(c.var.auth, id === sessionId)
    if (!permission.ok) return deny(c, permission)
    const revoked = await getDb()
      .update(sessions)
      .set({ revokedAt: Date.now() })
      .where(and(eq(sessions.id, id), eq(sessions.householdId, householdId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id })
    if (revoked.length === 0) return fail(c, 404, '端末が見つかりません')
    if (id === sessionId) clearSessionCookie(c)
    return c.json({ ok: true as const, self: id === sessionId }, 200)
  })

export const inviteRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .post('/', async (c) => {
    const { householdId, sessionId } = c.var.auth
    const { token, code, expiresAt } = await createInvite(getDb(), householdId, sessionId)
    const url = `${new URL(c.req.url).origin}/join?t=${token}`
    return c.json({ url, code: formatInviteCode(code), expiresAt }, 200)
  })
  .post('/move', async (c) => {
    const { householdId, sessionId, memberId } = c.var.auth
    const { token, code } = await createInvite(getDb(), householdId, sessionId, memberId)
    return c.json({ token, code: formatInviteCode(code) }, 200)
  })
