import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { formatInviteCode } from '../src/lib/auth.ts'
import { lineKey, parseIngredientText } from '../src/lib/ingredients.ts'
import {
  PHOTO_LONG_SIDE,
  THUMB_LONG_SIDE,
  newPhotoKey,
  photoObjectKey,
} from '../src/lib/photos.ts'
import type { MealSlot } from '../src/lib/meal-slots.ts'
import { DEFAULT_TAGS, TAG_KINDS, type TagKind } from '../src/lib/tags.ts'
import { inviteSql, q } from './create-household.ts'
import { d1Exec, r2Put, targetFromArgs } from './cf.ts'
import { solidJpeg } from './solid-jpeg.ts'

const target = targetFromArgs('使い方: node scripts/seed.ts (--local | --remote)')

const HOUSEHOLD = 'hh_demo'
const MEMBERS = [
  { id: 'm_demo_1', name: 'わたし' },
  { id: 'm_demo_2', name: 'パートナー' },
  { id: 'm_demo_3', name: 'ゲスト' },
]
const PHOTO_DIR = '.cloudflare/seed-photos'

type SeedDish = {
  name: string
  url: string | null
  servings?: number
  ingredients: string[]
  memo: string | null
  courses: string[]
  logs: [number, string[], string[], string | null, string | null, string?][]
  legacyComment?: [number, string]
}

const FAV = '最高'
const AGAIN = 'リピあり'
const NG = '苦手'
const FAIL = '失敗'
const MEH = '微妙'

const seedDishes: SeedDish[] = [
  {
    name: '鶏むね肉の照り焼き',
    url: 'https://cookpad.com/jp/recipes/1234567',
    ingredients: ['鶏むね肉 1枚(300g)', '醤油 大さじ2', 'みりん 大さじ2', '砂糖 小さじ2', '片栗粉 適量'],
    courses: ['主菜'],
    memo: '片栗粉をまぶすとしっとり',
    logs: [
      [2, [AGAIN], [], null, null, '#c8743c'],
      [9, [], [FAV], '少し甘め', null, '#d08a4a'],
      [17, [AGAIN], [], null, null],
      [26, [], [MEH], null, null],
      [38, [AGAIN], [AGAIN], null, '定番'],
      [52, [], [], null, null],
      [66, [AGAIN], [], null, null],
    ],
  },
  {
    name: '豚の生姜焼き',
    url: 'https://www.youtube.com/watch?v=shogayaki',
    ingredients: ['豚ロース 200g', '生姜 1かけ', '玉ねぎ 1/2個', '醤油 大さじ2', 'みりん 大さじ2'],
    courses: ['主菜'],
    memo: null,
    logs: [
      [10, [AGAIN], [FAV], null, null, '#a0603a'],
      [31, [AGAIN], [AGAIN], null, null],
      [47, [FAV], [], '生姜多めが正解', null],
      [73, [AGAIN], [], null, null],
    ],
  },
  {
    name: '麻婆豆腐',
    url: 'https://www.instagram.com/reel/C0mapo0tofu/',
    ingredients: ['豆腐 1丁', '豚ひき肉 150g', '豆板醤 小さじ1', '甜麺醤 大さじ1', '長ねぎ 1/2本', '花椒 少々'],
    courses: ['主菜'],
    memo: '花椒は最後に',
    logs: [
      [6, [FAV], [FAV], '花椒を多めにしたら最高', 'しびれた', '#b8322a'],
      [34, [FAV], [], null, null],
      [61, [FAV], [FAV], null, null],
    ],
  },
  {
    name: '肉じゃが',
    url: 'https://www.kurashiru.com/recipes/nikujaga',
    servings: 4,
    ingredients: ['牛こま肉 200g', 'じゃがいも 4個', '玉ねぎ 1個', 'にんじん 1本', 'しらたき 1袋'],
    courses: ['主菜'],
    memo: null,
    legacyComment: [1, 'じゃがいもは男爵がいい'],
    logs: [
      [85, [FAV], [AGAIN], 'また作りたい', null, '#9a5a3a'],
      [89, [AGAIN], [FAV], null, null],
    ],
  },
  {
    name: '鮭のちゃんちゃん焼き',
    url: 'https://www.instagram.com/p/C0chanchan/',
    ingredients: ['鮭 2切れ', 'キャベツ 1/4個', 'しめじ 1パック', '味噌 大さじ2', 'バター 10g'],
    courses: ['主菜'],
    memo: null,
    logs: [
      [70, [AGAIN], [], null, null],
      [80, [], [AGAIN], null, null],
    ],
  },
  {
    name: 'カレーライス',
    url: null,
    servings: 4,
    ingredients: ['豚こま肉 300g', 'じゃがいも 2個', 'にんじん 1本', '玉ねぎ 2個', 'カレールー 1/2箱'],
    courses: ['主食', '主菜'],
    memo: '翌日のほうがおいしい',
    logs: [
      [20, [AGAIN], [AGAIN], null, null, '#c9a030'],
      [44, [], [], null, null],
      [58, [FAV], [AGAIN], null, null],
      [77, [AGAIN], [], null, null],
    ],
  },
  {
    name: '親子丼',
    url: 'https://youtu.be/oyakodon',
    ingredients: ['鶏もも肉 1枚', '卵 3個', '玉ねぎ 1/2個', 'めんつゆ 大さじ3'],
    courses: ['主食'],
    memo: null,
    logs: [
      [40, [FAIL], [NG], '卵が固まりすぎた', 'ちょっと苦手'],
      [63, [], [], null, null],
      [82, [], [], null, null],
    ],
  },
  {
    name: 'ナスの揚げびたし',
    url: 'https://cookpad.com/jp/recipes/7654321',
    ingredients: ['なす 3本', 'めんつゆ 100ml', '生姜 1かけ', '大葉 5枚'],
    courses: ['副菜'],
    memo: null,
    logs: [
      [55, [], [AGAIN], null, null],
      [75, [], [], null, null],
    ],
  },
  {
    name: '豚汁',
    url: null,
    servings: 4,
    ingredients: ['豚バラ肉 150g', '大根 5cm', 'にんじん 1/2本', 'ごぼう 1/2本', '豆腐 1/2丁', '味噌 大さじ4'],
    courses: ['汁物'],
    memo: null,
    logs: [
      [15, [AGAIN], [FAV], null, null, '#8a6a4a'],
      [42, [], [AGAIN], null, null],
      [68, [FAV], [], null, null],
    ],
  },
  {
    name: '回鍋肉',
    url: null,
    ingredients: ['豚バラ肉 200g', 'キャベツ 1/4個', 'ピーマン２個', '甜麺醤 大さじ1と1/2', '【合わせ調味料】', '塩こしょう 少々'],
    courses: ['主菜'],
    memo: 'まだ作っていない',
    logs: [],
  },
]

function daysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function cooksOf(logNumber: number): string[] {
  const [mine, partners] = [MEMBERS[0]!.id, MEMBERS[1]!.id]
  return [[mine, partners], [mine], [partners], []][logNumber % 4]!
}

const lines: string[] = [
  `DELETE FROM shopping_marks WHERE meal_plan_id IN (SELECT id FROM meal_plans WHERE household_id = ${q(HOUSEHOLD)});`,
  `DELETE FROM shopping_items WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM meal_plans WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM invites WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM sessions WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM cook_log_cooks WHERE log_id IN (SELECT l.id FROM cook_logs l JOIN dishes d ON d.id = l.dish_id WHERE d.household_id = ${q(HOUSEHOLD)});`,
  `DELETE FROM log_reactions WHERE log_id IN (SELECT l.id FROM cook_logs l JOIN dishes d ON d.id = l.dish_id WHERE d.household_id = ${q(HOUSEHOLD)});`,
  `DELETE FROM log_comments WHERE log_id IN (SELECT l.id FROM cook_logs l JOIN dishes d ON d.id = l.dish_id WHERE d.household_id = ${q(HOUSEHOLD)});`,
  `DELETE FROM dish_tags WHERE dish_id IN (SELECT id FROM dishes WHERE household_id = ${q(HOUSEHOLD)});`,
  `DELETE FROM cook_logs WHERE dish_id IN (SELECT id FROM dishes WHERE household_id = ${q(HOUSEHOLD)});`,
  `DELETE FROM dishes WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM tags WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM members WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM households WHERE id = ${q(HOUSEHOLD)};`,
  `INSERT INTO households (id, name, created_at) VALUES (${q(HOUSEHOLD)}, 'わが家', 0);`,
  `INSERT INTO members (id, household_id, name, sort_order, created_at) VALUES ${MEMBERS.map(
    (m, i) => `(${q(m.id)}, ${q(HOUSEHOLD)}, ${q(m.name)}, 0, ${i})`,
  ).join(', ')};`,
  `UPDATE households SET owner_member_id = ${q(MEMBERS[0]!.id)} WHERE id = ${q(HOUSEHOLD)};`,
]

const tagIds = new Map<string, string>()
TAG_KINDS.flatMap((kind) => DEFAULT_TAGS[kind].map(({ key, name }) => ({ kind, key, name }))).forEach(({ kind, key, name }, i) => {
  const id = `t_demo_${kind}_${i + 1}`
  tagIds.set(`${kind}:${name}`, id)
  lines.push(
    `INSERT INTO tags (id, household_id, kind, name, key) VALUES (${q(id)}, ${q(HOUSEHOLD)}, ${q(kind)}, ${q(name)}, ${q(key)});`,
  )
})
const tagId = (kinds: TagKind[], name: string) => {
  const id = kinds.map((kind) => tagIds.get(`${kind}:${name}`)).find((found) => found !== undefined)
  if (!id) throw new Error(`タグ「${name}」が無い`)
  return id
}

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

rmSync(PHOTO_DIR, { recursive: true, force: true })
mkdirSync(PHOTO_DIR, { recursive: true })
const photoObjects: { key: string; file: string }[] = []

function writePhoto(logId: string, color: string): string {
  const photoKey = newPhotoKey(HOUSEHOLD, logId, 'seed')
  const sizes = [
    ['full', PHOTO_LONG_SIDE],
    ['thumb', THUMB_LONG_SIDE],
  ] as const
  for (const [size, long] of sizes) {
    const file = `${PHOTO_DIR}/${logId}-${size}.jpg`
    writeFileSync(file, solidJpeg(long, (long * 3) / 4, rgb(color)))
    photoObjects.push({ key: photoObjectKey(photoKey, size), file })
  }
  return photoKey
}

let logCount = 0
seedDishes.forEach((dish, i) => {
  const dishId = `d_demo_${String(i + 1).padStart(2, '0')}`
  lines.push(
    `INSERT INTO dishes (id, household_id, name, reference_url, servings, ingredients, memo, created_at) VALUES (${q(dishId)}, ${q(HOUSEHOLD)}, ${q(dish.name)}, ${q(dish.url)}, ${dish.servings ?? 2}, ${q(JSON.stringify(parseIngredientText(dish.ingredients.join('\n'))))}, ${q(dish.memo)}, ${i});`,
  )
  for (const course of dish.courses) {
    lines.push(`INSERT INTO dish_tags (dish_id, tag_id) VALUES (${q(dishId)}, ${q(tagId(['course'], course))});`)
  }
  dish.logs.forEach(([ago, mine, partners, myComment, partnersComment, color], n) => {
    logCount++
    const logId = `l_demo_${String(logCount).padStart(2, '0')}`
    const photoKey = color ? writePhoto(logId, color) : null
    const legacy = dish.legacyComment?.[0] === n ? dish.legacyComment[1] : null
    lines.push(
      `INSERT INTO cook_logs (id, dish_id, cooked_on, comment, photo_key, created_at) VALUES (${q(logId)}, ${q(dishId)}, ${q(daysAgo(ago))}, ${q(legacy)}, ${q(photoKey)}, ${logCount});`,
    )
    const perMember = [
      [MEMBERS[0]!.id, mine, myComment],
      [MEMBERS[1]!.id, partners, partnersComment],
    ] as const
    for (const [member, reactions, comment] of perMember) {
      for (const name of reactions) {
        lines.push(
          `INSERT INTO log_reactions (log_id, member_id, tag_id) VALUES (${q(logId)}, ${q(member)}, ${q(tagId(['rating', 'memo'], name))});`,
        )
      }
      if (comment) {
        lines.push(
          `INSERT INTO log_comments (log_id, member_id, comment, updated_at) VALUES (${q(logId)}, ${q(member)}, ${q(comment)}, ${logCount});`,
        )
      }
    }
    const cooks = cooksOf(logCount)
    if (cooks.length > 0) {
      lines.push(
        `INSERT INTO cook_log_cooks (log_id, member_id) VALUES ${cooks.map((member) => `(${q(logId)}, ${q(member)})`).join(', ')};`,
      )
    }
  })
})

if (seedDishes.length !== 10 || logCount !== 30) {
  throw new Error(`料理10件・記録30件のはずが ${seedDishes.length} 件・${logCount} 件`)
}

const seedPlans: [string, number, number, number, MealSlot, 'cooked' | 'other' | 'skipped' | null, string | null][] = [
  ['p_demo_01', 0, 2, 2, 'dinner', null, null],
  ['p_demo_02', -1, 10, 2, 'dinner', null, null],
  ['p_demo_03', -3, 5, 2, 'dinner', null, null],
  ['p_demo_04', -5, 4, 3, 'dinner', null, null],
  ['p_demo_05', 2, 7, 2, 'dinner', 'skipped', null],
  ['p_demo_06', 6, 3, 2, 'dinner', 'cooked', 'l_demo_12'],
  ['p_demo_07', 0, 7, 1, 'breakfast', null, null],
  ['p_demo_08', 1, 6, 2, 'dinner', null, null],
  ['p_demo_09', 3, 8, 2, 'lunch', 'other', null],
]
seedPlans.forEach(([id, ago, dish, servings, meal, outcome, logId], i) => {
  const dishId = `d_demo_${String(dish).padStart(2, '0')}`
  lines.push(
    `INSERT INTO meal_plans (id, household_id, dish_id, planned_on, servings, meal, outcome, cook_log_id, created_at) VALUES (${q(id)}, ${q(HOUSEHOLD)}, ${q(dishId)}, ${q(daysAgo(ago))}, ${servings}, ${q(meal)}, ${q(outcome)}, ${q(logId)}, ${i});`,
  )
})

// SQLite string literals have no escapes, so \x01 is spliced in as char(1)
const sqlKey = (key: string) => q(key).replace(/\u0001/g, "' || char(1) || '")

const seedMarks: [string, string, string | null, boolean, 'bought' | 'home'][] = [
  ['p_demo_02', '豚バラ肉', 'g', true, 'bought'],
  ['p_demo_02', '塩こしょう', '少々', false, 'home'],
]
seedMarks.forEach(([planId, name, unit, hasAmount, state], i) => {
  lines.push(
    `INSERT INTO shopping_marks (meal_plan_id, ingredient_key, state, updated_at) VALUES (${q(planId)}, ${sqlKey(lineKey(name, unit, hasAmount))}, ${q(state)}, ${i + 1});`,
  )
})

const seedItems: [string, boolean][] = [
  ['牛乳', false],
  ['卵', true],
]
seedItems.forEach(([text, bought], i) => {
  const at = i + 1
  lines.push(
    `INSERT INTO shopping_items (id, household_id, text, state, created_at, updated_at) VALUES (${q(`s_demo_${String(at).padStart(2, '0')}`)}, ${q(HOUSEHOLD)}, ${q(text)}, ${bought ? "'bought'" : 'NULL'}, ${at}, ${at});`,
  )
})

const invite = await inviteSql(q(HOUSEHOLD))
lines.push(invite.line)
const origin = (process.env.SEED_ORIGIN ?? 'http://localhost:3210').replace(/\/$/, '')

d1Exec(target, lines.join('\n'))
for (const { key, file } of photoObjects) r2Put(target, key, file, 'image/jpeg')
console.log(
  `メンバー${MEMBERS.length}人・料理${seedDishes.length}件・記録${logCount}件・写真${photoObjects.length / 2}枚・予定${seedPlans.length}件・買い物の印${seedMarks.length}件・手で足した物${seedItems.length}品を入れました`,
)
const inviteText = `デモの家の招待(24時間・1回だけ)\n  リンク: ${origin}/join?t=${invite.token}\n  コード: ${formatInviteCode(invite.code)}\n`
writeFileSync('.cloudflare/seed-invite.txt', inviteText)
console.log(inviteText)
