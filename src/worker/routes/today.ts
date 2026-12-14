import { and, count, eq, gt, isNull, lte } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { cookLogs, dishes, mealPlans, shoppingItems } from '~/db/schema'
import { addDays, isIsoDate, todayInJapan } from '~/lib/dates'
import { pickCandidates } from '~/lib/plans'
import { dishStats, listLogs, listMembers, listPlans } from '../queries'
import { type AppEnv, requireSession } from '../session'

// 「今日」の画面。今日は端末の日付(記録画面の日付の初期値と同じ)で受け取る
const UPCOMING_DAYS = 6

export const todayRoutes = new Hono<AppEnv>().use(requireSession).get(
  '/',
  validator('query', (query) => ({ date: isIsoDate(query.date) ? query.date : todayInJapan() })),
  async (c) => {
    const { date } = c.req.valid('query')
    const { householdId } = c.var.auth
    const db = getDb()
    const [members, plans, logs, upcoming, [left], dishRows] = await Promise.all([
      listMembers(db, householdId),
      listPlans(db, householdId, eq(mealPlans.plannedOn, date)),
      listLogs(db, householdId, eq(cookLogs.cookedOn, date)),
      listPlans(
        db,
        householdId,
        and(
          gt(mealPlans.plannedOn, date),
          lte(mealPlans.plannedOn, addDays(date, UPCOMING_DAYS)),
          isNull(mealPlans.cookLogId),
        ),
      ),
      db
        .select({ n: count() })
        .from(shoppingItems)
        .where(and(eq(shoppingItems.householdId, householdId), isNull(shoppingItems.checkedAt))),
      db
        .select({ id: dishes.id, name: dishes.name, referenceUrl: dishes.referenceUrl, ...dishStats })
        .from(dishes)
        .where(eq(dishes.householdId, householdId)),
    ])
    return c.json(
      {
        date,
        members,
        plans,
        logs,
        upcoming,
        shoppingLeft: left?.n ?? 0,
        candidates: pickCandidates(dishRows, date),
      },
      200,
    )
  },
)
