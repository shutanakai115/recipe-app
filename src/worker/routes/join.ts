import { eq, sql } from 'drizzle-orm'
import { type Context, Hono } from 'hono'
import { validator } from 'hono/validator'
import { type Db, batchSql, getDb } from '~/db/client'
import { households } from '~/db/schema'
import {
  INVITE_UNUSABLE,
  type InviteRef,
  type JoinInput,
  formatInviteCode,
  guessDeviceName,
  hashToken,
  inviteCodeFromToken,
  isToken,
  newToken,
  parseInviteRef,
  parseJoinInput,
} from '~/lib/auth'
import { MAX_MEMBERS } from '~/lib/members'
import { type UsableInvite, checkInvite, findUsableInvite } from '../invites'
import { activeOnly, listMembers } from '../queries'
import { fail, jsonBody, setSessionCookie } from '../session'
import { insertMemberSql } from './members'

type JoinRequest = ({ token: string } | { code: string }) &
  ({ memberId: string } | { newMemberName: string }) & { deviceName?: string }

// 形の違う token やコードも、期限切れ・使用済み・存在しない招待と同じ 404 にする
const inviteStatus = (error: string) => (error === INVITE_UNUSABLE ? 404 : 400)

// 「あなたは誰ですか」に出す家の名前と、外していないメンバー
async function preview(db: Db, c: Context, invite: UsableInvite) {
  const [[household], memberList] = await Promise.all([
    db.select({ name: households.name }).from(households).where(eq(households.id, invite.householdId)),
    listMembers(db, invite.householdId),
  ])
  const active = activeOnly(memberList).map(({ id, name }) => ({ id, name }))
  return {
    household: { name: household?.name ?? '' },
    members: active,
    canAddMember: active.length < MAX_MEMBERS,
    suggestedDeviceName: guessDeviceName(c.req.header('User-Agent') ?? ''),
  }
}

async function check(c: Context, ref: InviteRef) {
  const result = await checkInvite(getDb(), c, ref)
  if (result.kind === 'wait') return { error: fail(c, 409, result.message) }
  if (result.kind === 'unusable') return { error: fail(c, 404, INVITE_UNUSABLE) }
  return { invite: result.invite }
}

// 招待はログイン前に使うので、ここだけ requireSession を通さない
export const joinRoutes = new Hono()
  // リンクで開いたとき。リンクを持っている人には、ホーム画面のアプリで打つコードも見せる
  .get(
    '/',
    validator('query', (query) => ({ t: isToken(query.t) ? query.t : '' })),
    async (c) => {
      const { t: token } = c.req.valid('query')
      const { invite, error } = await check(c, { token })
      if (error) return error
      const code = formatInviteCode(await inviteCodeFromToken(token))
      return c.json({ ...(await preview(getDb(), c, invite)), code }, 200)
    },
  )
  // ホーム画面のアプリでコードを打ったとき
  .post('/lookup', jsonBody<{ code: string }, InviteRef>(parseInviteRef, inviteStatus), async (c) => {
    const { invite, error } = await check(c, c.req.valid('json'))
    if (error) return error
    return c.json(await preview(getDb(), c, invite), 200)
  })
  // 招待を使って、この端末のセッションを作る。新しい人の追加・セッション作成・招待の消費は1つのバッチ
  .post('/', jsonBody<JoinRequest, JoinInput>(parseJoinInput, inviteStatus), async (c) => {
    const input = c.req.valid('json')
    const { invite, error } = await check(c, input.invite)
    if (error) return error

    const db = getDb()
    const now = Date.now()
    const { householdId } = invite
    const sessionId = crypto.randomUUID()
    const memberId = input.as.kind === 'member' ? input.as.memberId : crypto.randomUUID()
    const token = newToken()
    const usable = sql`exists (select 1 from invites where id = ${invite.id} and used_at is null and expires_at > ${now})`
    const results = await batchSql([
      ...(input.as.kind === 'new'
        ? [insertMemberSql(householdId, memberId, input.as.name, usable)]
        : []),
      sql`
        insert into sessions (id, household_id, member_id, name, token_hash, created_at, last_used_at)
        select ${sessionId}, ${householdId}, ${memberId}, ${input.deviceName}, ${await hashToken(token)}, ${now}, ${now}
        where ${usable} and exists (
          select 1 from members where id = ${memberId} and household_id = ${householdId} and archived_at is null)`,
      // 持ち主のまだ決まっていない家(invite:create で作ったばかりの家)は、最初に入った人を持ち主にする
      sql`
        update households set owner_member_id = ${memberId}
        where id = ${householdId} and owner_member_id is null and exists (select 1 from sessions where id = ${sessionId})`,
      sql`
        update invites set used_at = ${now}
        where id = ${invite.id} and used_at is null and exists (select 1 from sessions where id = ${sessionId})`,
    ])
    const consumed = results.at(-1)!.meta.changes === 1
    // 招待がまだ使えるなら、通らなかったのはメンバーの側(8人いる・選んだ人がいない)
    if (!consumed) {
      if (!(await findUsableInvite(db, input.invite, now))) return fail(c, 404, INVITE_UNUSABLE)
      if (input.as.kind === 'new') return fail(c, 409, `メンバーは${MAX_MEMBERS}人までです`)
      return fail(c, 400, 'メンバーが見つかりません')
    }
    setSessionCookie(c, token)
    return c.json({ ok: true as const }, 200)
  })
