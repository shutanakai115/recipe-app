import { eq, max } from 'drizzle-orm'
import { Hono } from 'hono'
import { getDb } from '~/db/client'
import { appOpens } from '~/db/schema'
import { countsAsOpen } from '~/lib/chef-life'
import { todayInJapan } from '~/lib/dates'
import { viewChef } from '../chef'
import { type AppEnv, requireSession } from '../session'

export const chefRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/', async (c) => c.json(await viewChef(getDb(), c.var.auth.householdId, todayInJapan()), 200))

export const openRoutes = new Hono<AppEnv>().use(requireSession).post('/', async (c) => {
  const { householdId, memberId } = c.var.auth
  const db = getDb()
  const [last] = await db.select({ openedAt: max(appOpens.openedAt) }).from(appOpens).where(eq(appOpens.memberId, memberId))
  const now = Date.now()
  const counted = countsAsOpen(last?.openedAt ?? null, now)
  if (counted) await db.insert(appOpens).values({ householdId, memberId, openedAt: now }).onConflictDoNothing()
  return c.json({ ok: true as const, counted }, 200)
})
