import { type SQL, and, eq, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { type Db, getDb } from '~/db/client'
import { members } from '~/db/schema'
import {
  MAX_MEMBERS,
  MIN_MEMBERS,
  checkCanAddMember,
  checkCanArchiveMember,
  parseMemberName,
} from '~/lib/members'
import { activeOnly, listMembers } from '../queries'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

export const activeCountSql = (householdId: string) =>
  sql`(select count(*) from members where household_id = ${householdId} and archived_at is null)`

// 人数の確認と追加を1文にして、同時に足されても8人を超えないようにする。when で条件を足せる。
// メンバーは足した順(created_at)に並べる。sort_order の列は前の版の並び替えの名残で、0 を入れておく
export const insertMemberSql = (
  householdId: string,
  memberId: string,
  name: string,
  when: SQL = sql`1`,
) => sql`
  insert into members (id, household_id, name, sort_order)
  select ${memberId}, ${householdId}, ${name}, 0
  where ${activeCountSql(householdId)} < ${MAX_MEMBERS} and ${when}`

async function activeCount(db: Db, householdId: string) {
  return activeOnly(await listMembers(db, householdId)).length
}

const parseName = (raw: unknown) =>
  parseMemberName(typeof raw === 'object' && raw ? (raw as { name?: unknown }).name : undefined)

const MEMBER_NOT_FOUND = 'メンバーが見つかりません'
const ok = { ok: true as const }

export const memberRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/', async (c) => c.json(await listMembers(getDb(), c.var.auth.householdId), 200))
  .post('/', jsonBody<{ name: string }, string>(parseName), async (c) => {
    const { householdId } = c.var.auth
    const result = await getDb().run(insertMemberSql(householdId, crypto.randomUUID(), c.req.valid('json')))
    if (result.meta.changes === 0) return fail(c, 409, `メンバーは${MAX_MEMBERS}人までです`)
    return c.json(ok, 200)
  })
  .patch('/:id', jsonBody<{ name: string }, string>(parseName), async (c) => {
    await getDb()
      .update(members)
      .set({ name: c.req.valid('json') })
      .where(and(eq(members.id, c.req.param('id')), eq(members.householdId, c.var.auth.householdId)))
    return c.json(ok, 200)
  })
  .post('/:id/archive', async (c) => {
    const { householdId } = c.var.auth
    const db = getDb()
    const result = await db.run(sql`
      update members set archived_at = ${Date.now()}
      where id = ${c.req.param('id')} and household_id = ${householdId} and archived_at is null
        and ${activeCountSql(householdId)} > ${MIN_MEMBERS}`)
    if (result.meta.changes === 0) {
      const check = checkCanArchiveMember(await activeCount(db, householdId))
      return fail(c, check.ok ? 404 : 409, check.ok ? MEMBER_NOT_FOUND : check.error)
    }
    return c.json(ok, 200)
  })
  .post('/:id/restore', async (c) => {
    const { householdId } = c.var.auth
    const db = getDb()
    const result = await db.run(sql`
      update members set archived_at = null
      where id = ${c.req.param('id')} and household_id = ${householdId} and archived_at is not null
        and ${activeCountSql(householdId)} < ${MAX_MEMBERS}`)
    if (result.meta.changes === 0) {
      const check = checkCanAddMember(await activeCount(db, householdId))
      return fail(c, check.ok ? 404 : 409, check.ok ? MEMBER_NOT_FOUND : check.error)
    }
    return c.json(ok, 200)
  })
