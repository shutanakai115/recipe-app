import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { getDb } from '~/db/client'
import { households } from '~/db/schema'
import { parseDayStart } from '~/lib/today'
import { type AppEnv, jsonBody, requireSession } from '../session'

const parse = (raw: unknown) =>
  parseDayStart(typeof raw === 'object' && raw ? (raw as { dayStart?: unknown }).dayStart : undefined)

export const householdRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .patch('/', jsonBody<{ dayStart: number }, number>(parse), async (c) => {
    await getDb()
      .update(households)
      .set({ dayStart: c.req.valid('json') })
      .where(eq(households.id, c.var.auth.householdId))
    return c.json({ ok: true as const }, 200)
  })
