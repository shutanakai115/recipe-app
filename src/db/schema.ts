import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core'

const createdAt = () =>
  integer('created_at')
    .notNull()
    .default(sql`(unixepoch('subsec') * 1000)`)

export const households = sqliteTable('households', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: createdAt(),
})

export const members = sqliteTable('members', {
  id: text('id').primaryKey(),
  householdId: text('household_id')
    .notNull()
    .references(() => households.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull(),
  // 外したメンバー。過去の★は残し、記録画面の★の行や一覧のメンバー別平均には出さない
  archivedAt: integer('archived_at'),
  createdAt: createdAt(),
})

export const dishes = sqliteTable(
  'dishes',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    referenceUrl: text('reference_url'),
    ingredients: text('ingredients').notNull().default('[]'),
    memo: text('memo'),
    createdAt: createdAt(),
  },
  (t) => [unique('dishes_household_name_unique').on(t.householdId, t.name)],
)

export const cookLogs = sqliteTable(
  'cook_logs',
  {
    id: text('id').primaryKey(),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    cookedOn: text('cooked_on').notNull(),
    comment: text('comment'),
    // R2 の写真。本体とサムネイルは `<photo_key>/full.jpg` と `<photo_key>/thumb.jpg`
    photoKey: text('photo_key'),
    createdAt: createdAt(),
  },
  (t) => [index('cook_logs_dish_cooked_on_idx').on(t.dishId, t.cookedOn)],
)

export const logRatings = sqliteTable(
  'log_ratings',
  {
    logId: text('log_id')
      .notNull()
      .references(() => cookLogs.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.logId, t.memberId] }),
    check('log_ratings_rating_range', sql`${t.rating} BETWEEN 1 AND 5`),
  ],
)

// 記録を作った人。0人の記録もある
export const cookLogCooks = sqliteTable(
  'cook_log_cooks',
  {
    logId: text('log_id')
      .notNull()
      .references(() => cookLogs.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.logId, t.memberId] })],
)

// ログイン中の端末。Cookie には乱数の token だけを置き、ここには SHA-256 のハッシュを持つ
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    // この端末を使う人。記録の「作った人」の初期値になる
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    name: text('name'),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: createdAt(),
    lastUsedAt: integer('last_used_at').notNull(),
    revokedAt: integer('revoked_at'),
  },
  (t) => [index('sessions_household_idx').on(t.householdId)],
)

// 端末を足すための1回きりの招待。リンクの token と手で打つコードのどちらで使っても、この行が使用済みになる
export const invites = sqliteTable('invites', {
  id: text('id').primaryKey(),
  householdId: text('household_id')
    .notNull()
    .references(() => households.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  // iPhone のホーム画面の PWA は Safari と Cookie が別なので、PWA の中ではリンクの代わりにコードを打つ
  codeHash: text('code_hash').notNull().unique(),
  // pnpm invite:create で作った招待は null
  createdBySessionId: text('created_by_session_id').references(() => sessions.id, {
    onDelete: 'set null',
  }),
  createdAt: createdAt(),
  expiresAt: integer('expires_at').notNull(),
  usedAt: integer('used_at'),
})

// 招待コードの照合に失敗した回数(接続元の IP ごと)。総当たりを待たせるのに使い、通ったら消す
export const inviteCodeAttempts = sqliteTable('invite_code_attempts', {
  ip: text('ip').primaryKey(),
  failures: integer('failures').notNull(),
  lastFailedAt: integer('last_failed_at').notNull(),
})
