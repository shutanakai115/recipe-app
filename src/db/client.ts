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

// 条件つきの insert/update を1つのバッチ(= 1トランザクション)で流す。
// drizzle の db.batch は db.run(sql) を受け付けないので、D1 に直接渡す。結果の meta.changes で通ったかを見る
export function batchSql(statements: SQL[]) {
  return env.DB.batch(
    statements.map((statement) => {
      const query = dialect.sqlToQuery(statement)
      return env.DB.prepare(query.sql).bind(...query.params)
    }),
  )
}
