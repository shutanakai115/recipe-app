import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import type { Hidden, Mood, Outcome, Stage, Temper, Way } from '../lib/chef.ts'
import type { Sight } from '../lib/chef-scenes.ts'
import type { MealSlot } from '../lib/meal-slots.ts'
import type { TagKey, TagKind } from '../lib/tags.ts'
import { DEFAULT_DAY_START } from '../lib/today.ts'

const createdAt = () =>
  integer('created_at')
    .notNull()
    .default(sql`(unixepoch('subsec') * 1000)`)

export const households = sqliteTable('households', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  ownerMemberId: text('owner_member_id'),
  dayStart: integer('day_start').notNull().default(DEFAULT_DAY_START),
  createdAt: createdAt(),
})

export const members = sqliteTable('members', {
  id: text('id').primaryKey(),
  householdId: text('household_id')
    .notNull()
    .references(() => households.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull(),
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
    servings: integer('servings').notNull().default(2),
    ingredients: text('ingredients').notNull().default('[]'),
    memo: text('memo'),
    photoKey: text('photo_key'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('dishes_household_name_unique')
      .on(t.householdId, t.name)
      .where(sql`${t.name} <> ''`),
  ],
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
    photoKey: text('photo_key'),
    mealId: text('meal_id').references(() => meals.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('cook_logs_dish_cooked_on_idx').on(t.dishId, t.cookedOn),
    index('cook_logs_meal_idx').on(t.mealId),
  ],
)

export const meals = sqliteTable(
  'meals',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    eatenOn: text('eaten_on').notNull(),
    meal: text('meal').$type<MealSlot>().notNull().default('dinner'),
    startedBy: text('started_by').references(() => members.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('meals_household_day_slot_unique').on(t.householdId, t.eatenOn, t.meal)],
)

export const mealFinishes = sqliteTable(
  'meal_finishes',
  {
    mealId: text('meal_id')
      .notNull()
      .references(() => meals.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    finishedAt: integer('finished_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.mealId, t.memberId] })],
)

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

export const tags = sqliteTable(
  'tags',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<TagKind>().notNull(),
    name: text('name').notNull(),
    key: text('key').$type<TagKey>(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('tags_household_kind_name_unique').on(t.householdId, t.kind, t.name),
    uniqueIndex('tags_household_key_unique').on(t.householdId, t.key),
  ],
)

export const dishTags = sqliteTable(
  'dish_tags',
  {
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.dishId, t.tagId] }), index('dish_tags_tag_idx').on(t.tagId)],
)

export const logReactions = sqliteTable(
  'log_reactions',
  {
    logId: text('log_id')
      .notNull()
      .references(() => cookLogs.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.logId, t.memberId, t.tagId] }), index('log_reactions_tag_idx').on(t.tagId)],
)

export const logComments = sqliteTable(
  'log_comments',
  {
    logId: text('log_id')
      .notNull()
      .references(() => cookLogs.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    comment: text('comment').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.logId, t.memberId] })],
)

export const mealPlans = sqliteTable(
  'meal_plans',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    plannedOn: text('planned_on').notNull(),
    note: text('note'),
    servings: integer('servings').notNull().default(2),
    outcome: text('outcome').$type<'cooked' | 'other' | 'skipped'>(),
    meal: text('meal').$type<MealSlot>().notNull().default('dinner'),
    cookLogId: text('cook_log_id')
      .unique()
      .references(() => cookLogs.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('meal_plans_household_planned_on_idx').on(t.householdId, t.plannedOn),
    index('meal_plans_dish_idx').on(t.dishId),
  ],
)

export const shoppingItems = sqliteTable(
  'shopping_items',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    amount: real('amount'),
    unit: text('unit'),
    state: text('state').$type<'bought' | 'home'>(),
    createdAt: createdAt(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('shopping_items_household_idx').on(t.householdId)],
)

export const shoppingMarks = sqliteTable(
  'shopping_marks',
  {
    mealPlanId: text('meal_plan_id')
      .notNull()
      .references(() => mealPlans.id, { onDelete: 'cascade' }),
    ingredientKey: text('ingredient_key').notNull(),
    state: text('state').$type<'bought' | 'home' | 'cleared'>(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.mealPlanId, t.ingredientKey] })],
)

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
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

export const invites = sqliteTable('invites', {
  id: text('id').primaryKey(),
  householdId: text('household_id')
    .notNull()
    .references(() => households.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  // iOS home-screen PWAs do not share cookies with Safari, so a link cannot sign them in
  codeHash: text('code_hash').notNull().unique(),
  createdBySessionId: text('created_by_session_id').references(() => sessions.id, {
    onDelete: 'set null',
  }),
  memberId: text('member_id').references(() => members.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
  expiresAt: integer('expires_at').notNull(),
  usedAt: integer('used_at'),
})

export const inviteCodeAttempts = sqliteTable('invite_code_attempts', {
  ip: text('ip').primaryKey(),
  failures: integer('failures').notNull(),
  lastFailedAt: integer('last_failed_at').notNull(),
})

export const ingredientReads = sqliteTable('ingredient_reads', {
  householdId: text('household_id')
    .primaryKey()
    .references(() => households.id, { onDelete: 'cascade' }),
  day: text('day').notNull(),
  dayCount: integer('day_count').notNull(),
  minuteStart: integer('minute_start').notNull(),
  minuteCount: integer('minute_count').notNull(),
})

export const chefs = sqliteTable(
  'chefs',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    name: text('name').notNull().default(''),
    bornOn: text('born_on').notNull(),
    graduatedOn: text('graduated_on'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('chefs_household_current_unique')
      .on(t.householdId)
      .where(sql`${t.graduatedOn} is null`),
  ],
)

export const chefForms = sqliteTable(
  'chef_forms',
  {
    chefId: text('chef_id')
      .notNull()
      .references(() => chefs.id, { onDelete: 'cascade' }),
    stage: text('stage').$type<Exclude<Stage, 'baby'>>().notNull(),
    mood: text('mood').$type<Mood>().notNull(),
    way: text('way').$type<Way>(),
    temper: text('temper').$type<Temper>().notNull(),
    hidden: text('hidden').$type<Hidden>(),
    shiny: integer('shiny', { mode: 'boolean' }).notNull(),
    since: text('since').notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.chefId, t.stage] })],
)

export const chefCooks = sqliteTable(
  'chef_cooks',
  {
    mealId: text('meal_id')
      .primaryKey()
      .references(() => meals.id, { onDelete: 'cascade' }),
    chefId: text('chef_id')
      .notNull()
      .references(() => chefs.id, { onDelete: 'cascade' }),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    outcome: text('outcome').$type<Outcome>().notNull(),
    happening: integer('happening', { mode: 'boolean' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('chef_cooks_chef_dish_idx').on(t.chefId, t.dishId)],
)

export const chefSights = sqliteTable(
  'chef_sights',
  {
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    chefId: text('chef_id')
      .notNull()
      .references(() => chefs.id, { onDelete: 'cascade' }),
    sight: text('sight').$type<Sight>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.chefId, t.sight] })],
)

export const appOpens = sqliteTable(
  'app_opens',
  {
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    openedAt: integer('opened_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.openedAt] }), index('app_opens_household_opened_idx').on(t.householdId, t.openedAt)],
)
