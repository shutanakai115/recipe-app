import { createServerFn } from '@tanstack/solid-start'
import { eq } from 'drizzle-orm'
import { getDb } from '~/db/client'
import { households } from '~/db/schema'
import { currentHouseholdId } from '~/server/session'

export const getSession = createServerFn({ method: 'GET' }).handler(async () => {
  const householdId = await currentHouseholdId()
  if (!householdId) return null
  const [row] = await getDb()
    .select({ id: households.id, name: households.name })
    .from(households)
    .where(eq(households.id, householdId))
  return row ?? null
})
