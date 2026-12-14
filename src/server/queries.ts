import { type SQL, and, asc, desc, eq } from 'drizzle-orm'
import type { Db } from '~/db/client'
import { cookLogs, dishes, logRatings, members } from '~/db/schema'

export type Member = { id: string; name: string }

export type LogEntry = {
  id: string
  dishId: string
  dishName: string
  cookedOn: string
  comment: string | null
  ratings: { memberId: string; rating: number }[]
}

export function listMembers(db: Db, householdId: string): Promise<Member[]> {
  return db
    .select({ id: members.id, name: members.name })
    .from(members)
    .where(eq(members.householdId, householdId))
    .orderBy(asc(members.sortOrder), asc(members.createdAt))
}

// その家の記録を新しい順に読む。where で日付や料理を足して絞る
export async function listLogs(db: Db, householdId: string, where?: SQL): Promise<LogEntry[]> {
  const logs = await db
    .select({
      id: cookLogs.id,
      dishId: cookLogs.dishId,
      dishName: dishes.name,
      cookedOn: cookLogs.cookedOn,
      comment: cookLogs.comment,
    })
    .from(cookLogs)
    .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
    .where(and(eq(dishes.householdId, householdId), where))
    .orderBy(desc(cookLogs.cookedOn), desc(cookLogs.createdAt))
  if (logs.length === 0) return []

  const ratings = await db
    .select({
      logId: logRatings.logId,
      memberId: logRatings.memberId,
      rating: logRatings.rating,
    })
    .from(logRatings)
    .innerJoin(cookLogs, eq(cookLogs.id, logRatings.logId))
    .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
    .innerJoin(members, eq(members.id, logRatings.memberId))
    .where(and(eq(dishes.householdId, householdId), where))
    .orderBy(asc(members.sortOrder))
  const byLog = new Map<string, LogEntry['ratings']>()
  for (const { logId, memberId, rating } of ratings) {
    const list = byLog.get(logId) ?? []
    list.push({ memberId, rating })
    byLog.set(logId, list)
  }
  return logs.map((log) => ({ ...log, ratings: byLog.get(log.id) ?? [] }))
}
