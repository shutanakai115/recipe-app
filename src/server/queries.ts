import { type SQL, and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import type { Db } from '~/db/client'
import { cookLogs, dishes, logRatings, members } from '~/db/schema'

// archived は外したメンバー。名前は過去の★の表示に使うので、外しても読む
export type Member = { id: string; name: string; archived: boolean }

export type LogEntry = {
  id: string
  dishId: string
  dishName: string
  cookedOn: string
  comment: string | null
  photoKey: string | null
  ratings: { memberId: string; rating: number }[]
}

// 外していないメンバーを並び順で先に、外したメンバーをそのあとに返す
export function listMembers(db: Db, householdId: string): Promise<Member[]> {
  return db
    .select({
      id: members.id,
      name: members.name,
      archived: sql<boolean>`${members.archivedAt} is not null`.mapWith(Boolean),
    })
    .from(members)
    .where(eq(members.householdId, householdId))
    .orderBy(sql`${members.archivedAt} is not null`, asc(members.sortOrder), asc(members.createdAt))
}

export const activeOnly = (list: Member[]) => list.filter((m) => !m.archived)

// その家の記録を新しい順に読む。where で日付や料理を足して絞る
export async function listLogs(db: Db, householdId: string, where?: SQL): Promise<LogEntry[]> {
  const logs = await db
    .select({
      id: cookLogs.id,
      dishId: cookLogs.dishId,
      dishName: dishes.name,
      cookedOn: cookLogs.cookedOn,
      comment: cookLogs.comment,
      photoKey: cookLogs.photoKey,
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

// その家の記録 id だけに当たる条件。他の家の記録 id を渡されたら何にも当たらない
export function logInHousehold(db: Db, householdId: string, logId: string) {
  return and(
    eq(cookLogs.id, logId),
    inArray(
      cookLogs.dishId,
      db.select({ id: dishes.id }).from(dishes).where(eq(dishes.householdId, householdId)),
    ),
  )
}
