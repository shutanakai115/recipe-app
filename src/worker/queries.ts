import { type SQL, and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import type { Db } from '~/db/client'
import { cookLogCooks, cookLogs, dishes, logRatings, members } from '~/db/schema'

// archived は外したメンバー。名前は過去の★と作った人の表示に使うので、外しても読む
export type Member = { id: string; name: string; archived: boolean }

export type LogEntry = {
  id: string
  dishId: string
  dishName: string
  cookedOn: string
  comment: string | null
  photoKey: string | null
  ratings: { memberId: string; rating: number }[]
  // 作った人の member id。メンバーの並び順
  cooks: string[]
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

function groupBy<T extends { logId: string }, V>(rows: T[], pick: (row: T) => V) {
  const byLog = new Map<string, V[]>()
  for (const row of rows) {
    const list = byLog.get(row.logId) ?? []
    list.push(pick(row))
    byLog.set(row.logId, list)
  }
  return byLog
}

// その家の記録を新しい順に読む。where で日付や料理を足して絞る
export async function listLogs(db: Db, householdId: string, where?: SQL): Promise<LogEntry[]> {
  const inHousehold = and(eq(dishes.householdId, householdId), where)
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
    .where(inHousehold)
    .orderBy(desc(cookLogs.cookedOn), desc(cookLogs.createdAt))
  if (logs.length === 0) return []

  const [ratings, cooks] = await Promise.all([
    db
      .select({ logId: logRatings.logId, memberId: logRatings.memberId, rating: logRatings.rating })
      .from(logRatings)
      .innerJoin(cookLogs, eq(cookLogs.id, logRatings.logId))
      .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
      .innerJoin(members, eq(members.id, logRatings.memberId))
      .where(inHousehold)
      .orderBy(asc(members.sortOrder)),
    db
      .select({ logId: cookLogCooks.logId, memberId: cookLogCooks.memberId })
      .from(cookLogCooks)
      .innerJoin(cookLogs, eq(cookLogs.id, cookLogCooks.logId))
      .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
      .innerJoin(members, eq(members.id, cookLogCooks.memberId))
      .where(inHousehold)
      .orderBy(asc(members.sortOrder)),
  ])
  const ratingsByLog = groupBy(ratings, ({ memberId, rating }) => ({ memberId, rating }))
  const cooksByLog = groupBy(cooks, (c) => c.memberId)
  return logs.map((log) => ({
    ...log,
    ratings: ratingsByLog.get(log.id) ?? [],
    cooks: cooksByLog.get(log.id) ?? [],
  }))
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
