import { createServerFn } from '@tanstack/solid-start'
import { and, eq } from 'drizzle-orm'
import { getDb } from '~/db/client'
import { members } from '~/db/schema'
import type { Validation } from '~/lib/log-input'
import { householdMiddleware } from '~/server/middleware'
import { type Member, listMembers } from '~/server/queries'

export const getMembers = createServerFn({ method: 'GET' })
  .middleware([householdMiddleware])
  .handler(({ context }) => listMembers(getDb(), context.householdId))

export const renameMembers = createServerFn({ method: 'POST' })
  .middleware([householdMiddleware])
  .validator((data: Member[]) => data)
  .handler(async ({ data, context }): Promise<Validation<null>> => {
    const renames = (Array.isArray(data) ? data : []).map((m) => ({
      id: String(m.id),
      name: typeof m.name === 'string' ? m.name.trim() : '',
    }))
    if (renames.some((m) => !m.name || m.name.length > 20)) {
      return { ok: false, error: '名前は1〜20文字で入れてください' }
    }
    if (renames.length === 0) return { ok: true, value: null }
    const db = getDb()
    const [first, ...rest] = renames.map((m) =>
      db
        .update(members)
        .set({ name: m.name })
        .where(and(eq(members.id, m.id), eq(members.householdId, context.householdId))),
    )
    await db.batch([first!, ...rest])
    return { ok: true, value: null }
  })
