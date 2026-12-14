import { and, asc, desc, eq, isNull } from 'drizzle-orm'
import { Hono } from 'hono'
import { getDb } from '~/db/client'
import { households, members, sessions } from '~/db/schema'
import { formatInviteCode, parseDeviceName } from '~/lib/auth'
import type { Validation } from '~/lib/log-input'
import { createInvite } from '../invites'
import { listMembers } from '../queries'
import { type AppEnv, clearSessionCookie, fail, jsonBody, requireSession } from '../session'

// この端末と家。画面はまずこれを読み、401 なら「招待リンクから開いてください」を出す
export const meRoutes = new Hono<AppEnv>().use(requireSession).get('/', async (c) => {
  const { householdId, sessionId, memberId } = c.var.auth
  const db = getDb()
  const [[household], [session], memberList] = await Promise.all([
    db.select({ id: households.id, name: households.name }).from(households).where(eq(households.id, householdId)),
    db.select({ name: sessions.name }).from(sessions).where(eq(sessions.id, sessionId)),
    listMembers(db, householdId),
  ])
  return c.json(
    {
      household: household!,
      session: { id: sessionId, name: session?.name ?? null, memberId },
      members: memberList,
    },
    200,
  )
})

type SessionPatch = { name?: string | null; memberId?: string }

function parseSessionPatch(raw: unknown): Validation<SessionPatch> {
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return {
    ok: true,
    value: {
      ...('name' in data ? { name: parseDeviceName(data.name) } : {}),
      ...(typeof data.memberId === 'string' && data.memberId ? { memberId: data.memberId } : {}),
    },
  }
}

export const sessionRoutes = new Hono<AppEnv>()
  .use(requireSession)
  // ログイン中の端末。ログアウトさせた端末は出さない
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
  // 自分の端末の名前と、この端末を使う人を変える
  .patch('/current', jsonBody<{ name?: string; memberId?: string }, SessionPatch>(parseSessionPatch), async (c) => {
    const { householdId, sessionId } = c.var.auth
    const patch = c.req.valid('json')
    const db = getDb()
    if (patch.memberId) {
      const [member] = await db
        .select({ id: members.id })
        .from(members)
        .where(
          and(
            eq(members.id, patch.memberId),
            eq(members.householdId, householdId),
            isNull(members.archivedAt),
          ),
        )
      if (!member) return fail(c, 400, 'メンバーが見つかりません')
    }
    if (Object.keys(patch).length > 0) {
      await db.update(sessions).set(patch).where(eq(sessions.id, sessionId))
    }
    return c.json({ ok: true as const }, 200)
  })
  // 1台ずつログアウトさせる。自分の端末なら Cookie も消す
  .delete('/:id', async (c) => {
    const { householdId, sessionId } = c.var.auth
    const id = c.req.param('id')
    const revoked = await getDb()
      .update(sessions)
      .set({ revokedAt: Date.now() })
      .where(and(eq(sessions.id, id), eq(sessions.householdId, householdId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id })
    if (revoked.length === 0) return fail(c, 404, '端末が見つかりません')
    if (id === sessionId) clearSessionCookie(c)
    return c.json({ ok: true as const, self: id === sessionId }, 200)
  })

// 別の端末を招待する。リンク(QR)とコードは同じ招待で、どちらかを使えば両方とも使えなくなる
export const inviteRoutes = new Hono<AppEnv>().use(requireSession).post('/', async (c) => {
  const { householdId, sessionId } = c.var.auth
  const { token, code, expiresAt } = await createInvite(getDb(), householdId, sessionId)
  const url = `${new URL(c.req.url).origin}/join?t=${token}`
  return c.json({ url, code: formatInviteCode(code), expiresAt }, 200)
})
