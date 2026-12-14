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
  passphraseHash: text('passphrase_hash').notNull(),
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
