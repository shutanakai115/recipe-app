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

const createdAt = () =>
  integer('created_at')
    .notNull()
    .default(sql`(unixepoch('subsec') * 1000)`)

export const households = sqliteTable('households', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // 家の持ち主。招待で最初に入った人(前からある家は一番古いメンバー)。メンバーを外す・戻す、ほかの端末をログアウトさせるのは持ち主だけ。
  // members が households を指すので、ここは外部キーにしない
  ownerMemberId: text('owner_member_id'),
  createdAt: createdAt(),
})

export const members = sqliteTable('members', {
  id: text('id').primaryKey(),
  householdId: text('household_id')
    .notNull()
    .references(() => households.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  // 使っていない(前の版の並び替えの名残)。メンバーは足した順(created_at)に並べる
  sortOrder: integer('sort_order').notNull(),
  // 外したメンバー。過去の反応・コメント・作った人には名前で残し、記録のシートの作った人の行には出さない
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
    // 空の文字は「名前なし」(リンクだけで登録した料理)。あとで名前を付けられる
    name: text('name').notNull(),
    referenceUrl: text('reference_url'),
    // 何人分のレシピか。材料の量はこの人数分
    servings: integer('servings').notNull().default(2),
    // 材料の JSON。[{ name, amount, unit, note? }](src/lib/ingredients.ts の Ingredient)
    ingredients: text('ingredients').notNull().default('[]'),
    memo: text('memo'),
    // 料理の写真(まだ作っていない料理にも出す)。記録の写真があればそちらを先に出す。R2 のキーの形は cook_logs.photo_key と同じ
    photoKey: text('photo_key'),
    createdAt: createdAt(),
  },
  // 名前の重複は、名前のある料理どうしだけで見る(名前なしは何件あってもよい)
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
    // 前の版の記録のコメント(誰が書いたかは持たない)。今のコメントは log_comments に一人ずつ
    comment: text('comment'),
    // R2 の写真。本体とサムネイルは `<photo_key>/full.jpg` と `<photo_key>/thumb.jpg`
    photoKey: text('photo_key'),
    // いただきますで作った記録の食事。前の版の記録と、料理のページから作った記録は空
    mealId: text('meal_id').references(() => meals.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('cook_logs_dish_cooked_on_idx').on(t.dishId, t.cookedOn),
    index('cook_logs_meal_idx').on(t.mealId),
  ],
)

// いただきますを押した食事(その日の、時間のタグ1つ。src/lib/meals.ts)。同じ日の同じ時間は1行だけで、先に押した1人の分を残す。
// eaten_on は予定の日(日付をまたいだ夜食も予定の日)。作った料理が1つも無ければ作らない。記録を全部消すと食事も消す
export const meals = sqliteTable(
  'meals',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    eatenOn: text('eaten_on').notNull(),
    // 時間のタグ。時間のタグは消せない。空は、0015 で夕食にできなかった前の版の食事だけ
    mealTagId: text('meal_tag_id').references(() => tags.id, { onDelete: 'set null' }),
    startedBy: text('started_by').references(() => members.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('meals_household_day_meal_unique').on(t.householdId, t.eatenOn, t.mealTagId)],
)

// ごちそうさまを送った人。反応とひとことは料理の記録ごとに log_reactions・log_comments に持つ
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

// 家ごとのタグ。kind は 'reaction' 記録への反応 / 'course' 料理の品目 / 'meal' 予定の時間(src/lib/tags.ts)。
// 名前は直せない。消すと付けた記録・料理から外れ、予定の時間は空になる
export const tags = sqliteTable(
  'tags',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<'reaction' | 'course' | 'meal'>().notNull(),
    name: text('name').notNull(),
    // 並べる順(足した順)。初めのタグは決まった順に振ってある
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('tags_household_kind_name_unique').on(t.householdId, t.kind, t.name)],
)

// 料理の品目のタグ(主食・主菜など。いくつでも)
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

// 記録への反応のタグ。一人ずつ付ける(最高・リピありなど。いくつでも)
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

// 記録へのコメント。一人1つ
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

// 献立の予定。記録とは別の表で、一覧の回数・最後に作った日には入れない。
// outcome が空ならまだ状態が決まっていない予定。'cooked' 予定どおり作った / 'other' 別の料理を作った / 'skipped' 作らなかった(やめた)。
// cook_log_id は作った記録(別の料理を作ったときはその料理の記録。記録しなかったときは空)。記録を消すと状態も空に戻す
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
    // 何人分作るか。材料の量は 予定の人数 / 料理の人数 倍にする
    servings: integer('servings').notNull().default(2),
    outcome: text('outcome').$type<'cooked' | 'other' | 'skipped'>(),
    // 時間のタグ(朝食・夕食など。必ず1つ。時間のタグは消せない。0015 より前の予定の空は夕食にした)
    mealTagId: text('meal_tag_id').references(() => tags.id, { onDelete: 'set null' }),
    // 1つの記録に結ぶ予定は1つまで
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

// 買い物リストの手で足した品目(家で1つ)。予定の材料は保存せず、予定から計算する(shopping_marks に印だけを持つ)。
// 量と単位は、前の版で予定の材料から足して、今の予定に移せなかった物だけが持つ。
// 印は updated_at の新しい方を残す(オフラインで付けた印をあとで送るため)
export const shoppingItems = sqliteTable(
  'shopping_items',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    // 品目の名前(手で足した物は打った文字)
    text: text('text').notNull(),
    amount: real('amount'),
    unit: text('unit'),
    // 印。'bought' 買った / 'home' 家にある / null まだ(src/lib/shopping.ts の MarkState)
    state: text('state').$type<'bought' | 'home'>(),
    createdAt: createdAt(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('shopping_items_household_idx').on(t.householdId)],
)

// 予定の材料の印。買い物リストの予定の材料は保存せず予定から計算するので、印だけを「どの予定の、どの材料の分か」ごとに持つ。
// ingredient_key は src/lib/shopping.ts の lineKey(名前・単位・量があるか)。予定を消すと印も消える。
// state は 'bought' 買った / 'home' 家にある / 'cleared' 買った物を消した / null まだ。印を外しても行は残し、updated_at の新しい方を残す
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
