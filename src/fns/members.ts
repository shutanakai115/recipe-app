import { createServerFn } from '@tanstack/solid-start'
import { and, eq, sql } from 'drizzle-orm'
import { type Db, getDb } from '~/db/client'
import { members } from '~/db/schema'
import type { Validation } from '~/lib/log-input'
import {
  MAX_MEMBERS,
  MIN_MEMBERS,
  checkCanAddMember,
  checkCanArchiveMember,
  checkReorder,
  parseMemberName,
} from '~/lib/members'
import { householdMiddleware } from '~/server/middleware'
import { activeOnly, listMembers } from '~/server/queries'

const activeCountSql = (householdId: string) =>
  sql`(select count(*) from members where household_id = ${householdId} and archived_at is null)`

async function activeCount(db: Db, householdId: string) {
  return activeOnly(await listMembers(db, householdId)).length
}

export const getMembers = createServerFn({ method: 'GET' })
  .middleware([householdMiddleware])
  .handler(({ context }) => listMembers(getDb(), context.householdId))

export const addMember = createServerFn({ method: 'POST' })
  .middleware([householdMiddleware])
  .validator((data: { name: string }) => data)
  .handler(async ({ data, context }): Promise<Validation<null>> => {
    const name = parseMemberName(data?.name)
    if (!name.ok) return name
    const { householdId } = context
    const db = getDb()
    const precheck = checkCanAddMember(await activeCount(db, householdId))
    if (!precheck.ok) return precheck
    // 人数の確認と追加を1文にして、同時に足されても8人を超えないようにする
    const result = await db.run(sql`
      insert into members (id, household_id, name, sort_order)
      select ${crypto.randomUUID()}, ${householdId}, ${name.value},
        (select coalesce(max(sort_order), -1) + 1 from members where household_id = ${householdId})
      where ${activeCountSql(householdId)} < ${MAX_MEMBERS}`)
    if (result.meta.changes === 0) return checkCanAddMember(MAX_MEMBERS)
    return { ok: true, value: null }
  })

export const renameMember = createServerFn({ method: 'POST' })
  .middleware([householdMiddleware])
  .validator((data: { id: string; name: string }) => data)
  .handler(async ({ data, context }): Promise<Validation<null>> => {
    const name = parseMemberName(data?.name)
    if (!name.ok) return name
    await getDb()
      .update(members)
      .set({ name: name.value })
      .where(and(eq(members.id, String(data.id)), eq(members.householdId, context.householdId)))
    return { ok: true, value: null }
  })

export const reorderMembers = createServerFn({ method: 'POST' })
  .middleware([householdMiddleware])
  .validator((data: { ids: string[] }) => data)
  .handler(async ({ data, context }): Promise<Validation<null>> => {
    const { householdId } = context
    const db = getDb()
    const active = activeOnly(await listMembers(db, householdId)).map((m) => m.id)
    const order = checkReorder(active, data?.ids)
    if (!order.ok) return order
    const [first, ...rest] = order.value.map((id, i) =>
      db
        .update(members)
        .set({ sortOrder: i })
        .where(and(eq(members.id, id), eq(members.householdId, householdId))),
    )
    await db.batch([first!, ...rest])
    return { ok: true, value: null }
  })

export const archiveMember = createServerFn({ method: 'POST' })
  .middleware([householdMiddleware])
  .validator((data: { id: string }) => ({ id: String(data?.id) }))
  .handler(async ({ data, context }): Promise<Validation<null>> => {
    const { householdId } = context
    const db = getDb()
    const precheck = checkCanArchiveMember(await activeCount(db, householdId))
    if (!precheck.ok) return precheck
    const result = await db.run(sql`
      update members set archived_at = ${Date.now()}
      where id = ${data.id} and household_id = ${householdId} and archived_at is null
        and ${activeCountSql(householdId)} > ${MIN_MEMBERS}`)
    if (result.meta.changes === 0) {
      return checkCanArchiveMember(await activeCount(db, householdId)).ok
        ? { ok: false, error: 'メンバーが見つかりません' }
        : checkCanArchiveMember(MIN_MEMBERS)
    }
    return { ok: true, value: null }
  })

export const restoreMember = createServerFn({ method: 'POST' })
  .middleware([householdMiddleware])
  .validator((data: { id: string }) => ({ id: String(data?.id) }))
  .handler(async ({ data, context }): Promise<Validation<null>> => {
    const { householdId } = context
    const db = getDb()
    const precheck = checkCanAddMember(await activeCount(db, householdId))
    if (!precheck.ok) return precheck
    const result = await db.run(sql`
      update members set archived_at = null,
        sort_order = (select coalesce(max(sort_order), -1) + 1 from members where household_id = ${householdId})
      where id = ${data.id} and household_id = ${householdId} and archived_at is not null
        and ${activeCountSql(householdId)} < ${MAX_MEMBERS}`)
    if (result.meta.changes === 0) {
      return checkCanAddMember(await activeCount(db, householdId)).ok
        ? { ok: false, error: 'メンバーが見つかりません' }
        : checkCanAddMember(MAX_MEMBERS)
    }
    return { ok: true, value: null }
  })
