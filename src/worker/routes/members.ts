import { type SQL, and, eq, isNull, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { getDb } from '~/db/client'
import { members, sessions } from '~/db/schema'
import { MAX_MEMBERS, MIN_MEMBERS, canArchiveMember, canRenameMember, canRestoreMember, parseMemberName } from '~/lib/members'
import { activeOnly, listMembers } from '../queries'
import { type AppEnv, deny, fail, jsonBody, requireSession } from '../session'

export const activeCountSql = (householdId: string) =>
  sql`(select count(*) from members where household_id = ${householdId} and archived_at is null)`

// 人数の確認と追加を1文にして、同時に足されても8人を超えないようにする。when で条件を足せる。
// メンバーを足すのは招待で入るときだけ。並びは足した順(created_at)で、sort_order の列は前の版の名残なので 0 を入れておく
export const insertMemberSql = (
  householdId: string,
  memberId: string,
  name: string,
  when: SQL = sql`1`,
) => sql`
  insert into members (id, household_id, name, sort_order)
  select ${memberId}, ${householdId}, ${name}, 0
  where ${activeCountSql(householdId)} < ${MAX_MEMBERS} and ${when}`

const parseName = (raw: unknown) =>
  parseMemberName(typeof raw === 'object' && raw ? (raw as { name?: unknown }).name : undefined)

const MEMBER_NOT_FOUND = 'メンバーが見つかりません'
const ok = { ok: true as const }

export const memberRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/', async (c) => c.json(await listMembers(getDb(), c.var.auth.householdId), 200))
  // 名前を直す。自分の名前だけ
  .patch('/:id', jsonBody<{ name: string }, string>(parseName), async (c) => {
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const permission = canRenameMember(c.var.auth, id)
    if (!permission.ok) return deny(c, permission)
    await getDb()
      .update(members)
      .set({ name: c.req.valid('json') })
      .where(and(eq(members.id, id), eq(members.householdId, householdId)))
    return c.json(ok, 200)
  })
  // 外す。持ち主だけ。外した人の端末はログアウトさせる
  .post('/:id/archive', async (c) => {
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const db = getDb()
    const memberList = await listMembers(db, householdId)
    if (!memberList.some((m) => m.id === id && !m.archived)) return fail(c, 404, MEMBER_NOT_FOUND)
    const permission = canArchiveMember(c.var.auth, id, activeOnly(memberList).length)
    if (!permission.ok) return deny(c, permission)
    // 同時に外されても最後の1人は残るよう、人数の条件は文の中でも見る
    const [archived] = await db.batch([
      db
        .update(members)
        .set({ archivedAt: Date.now() })
        .where(
          and(
            eq(members.id, id),
            eq(members.householdId, householdId),
            isNull(members.archivedAt),
            sql`${activeCountSql(householdId)} > ${MIN_MEMBERS}`,
          ),
        )
        .returning({ id: members.id }),
      db
        .update(sessions)
        .set({ revokedAt: Date.now() })
        .where(
          and(
            eq(sessions.memberId, id),
            eq(sessions.householdId, householdId),
            isNull(sessions.revokedAt),
            sql`exists (select 1 from members where id = ${id} and archived_at is not null)`,
          ),
        ),
    ])
    if (archived.length === 0) return fail(c, 409, '最後の1人は外せません')
    return c.json(ok, 200)
  })
  // 戻す。持ち主だけ。外したときにログアウトさせた端末は戻らない(招待で入り直す)
  .post('/:id/restore', async (c) => {
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const db = getDb()
    const memberList = await listMembers(db, householdId)
    if (!memberList.some((m) => m.id === id && m.archived)) return fail(c, 404, MEMBER_NOT_FOUND)
    const permission = canRestoreMember(c.var.auth, activeOnly(memberList).length)
    if (!permission.ok) return deny(c, permission)
    const result = await db.run(sql`
      update members set archived_at = null
      where id = ${id} and household_id = ${householdId} and archived_at is not null
        and ${activeCountSql(householdId)} < ${MAX_MEMBERS}`)
    if (result.meta.changes === 0) return fail(c, 409, `メンバーは${MAX_MEMBERS}人までです`)
    return c.json(ok, 200)
  })
