import { env } from 'cloudflare:workers'
import type { SQL } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import { SQLiteSyncDialect } from 'drizzle-orm/sqlite-core'
import * as schema from './schema'

export function getDb() {
  return drizzle(env.DB, { schema })
}

export type Db = ReturnType<typeof getDb>

const dialect = new SQLiteSyncDialect()

// drizzle's db.batch rejects db.run(sql) statements, so these go to D1 directly
export function batchSql(statements: SQL[]) {
  return env.DB.batch(
    statements.map((statement) => {
      const query = dialect.sqlToQuery(statement)
      return env.DB.prepare(query.sql).bind(...query.params)
    }),
  )
}
