import { eq, max } from 'drizzle-orm'
import { Hono } from 'hono'
import { getDb } from '~/db/client'
import { appOpens } from '~/db/schema'
import { countsAsOpen } from '~/lib/chef-life'
import { type SightReport, parseChefName, parseSight } from '~/lib/chef-scenes'
import { todayInJapan } from '~/lib/dates'
import { chefPagesOf, markSight, nameChef, viewChef } from '../chef'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

const ok = { ok: true as const }

export const chefRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/', async (c) => c.json(await viewChef(getDb(), c.var.auth.householdId, c.var.auth.memberId, todayInJapan()), 200))
  .get('/pages', async (c) => c.json(await chefPagesOf(getDb(), c.var.auth.householdId), 200))
  .put('/name', jsonBody<{ name: string }, string>((raw) => parseChefName(Object(raw).name)), async (c) => {
    await nameChef(getDb(), c.var.auth.householdId, c.req.valid('json'))
    return c.json(ok, 200)
  })
  .post('/sights', jsonBody<SightReport, SightReport>(parseSight), async (c) => {
    const { householdId, memberId } = c.var.auth
    const marked = await markSight(getDb(), householdId, memberId, c.req.valid('json'))
    return marked ? c.json(ok, 200) : fail(c, 404, 'シェフが見つかりません')
  })

export const openRoutes = new Hono<AppEnv>().use(requireSession).post('/', async (c) => {
  const { householdId, memberId } = c.var.auth
  const db = getDb()
  const [last] = await db.select({ openedAt: max(appOpens.openedAt) }).from(appOpens).where(eq(appOpens.memberId, memberId))
  const now = Date.now()
  const counted = countsAsOpen(last?.openedAt ?? null, now)
  if (counted) await db.insert(appOpens).values({ householdId, memberId, openedAt: now }).onConflictDoNothing()
  return c.json({ ok: true as const, counted }, 200)
})
