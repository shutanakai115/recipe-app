// デモの家を作り直す SQL を .wrangler/seed.sql に書き出す。
// 写真は単色の JPEG を .wrangler/seed-photos/ に書き、R2 に入れる一覧を .wrangler/seed-photos.json に書く。
// 先にデモの家の行を全部消してから入れ、写真のキーも固定なので、何度流しても同じ中身になる。
// 日付は流した日の「今日」から数えた日数で振る。
// 開発用の招待(リンクとコード)も作り、.wrangler/seed-invite.txt に書く。招待だけは流すたびに新しくなる
//   SEED_ORIGIN=http://localhost:3212 pnpm db:seed:local   (招待 URL の頭。省略時は http://localhost:3210)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { formatInviteCode } from '../src/lib/auth.ts'
import { lineKey, parseIngredientText } from '../src/lib/ingredients.ts'
import {
  PHOTO_LONG_SIDE,
  THUMB_LONG_SIDE,
  newPhotoKey,
  photoObjectKey,
} from '../src/lib/photos.ts'
import { inviteSql, q } from './create-household.ts'
import { solidJpeg } from './solid-jpeg.ts'

const HOUSEHOLD = 'hh_demo'
const MEMBERS = [
  { id: 'm_demo_1', name: 'わたし' },
  { id: 'm_demo_2', name: 'パートナー' },
  { id: 'm_demo_3', name: 'ゲスト' },
]
const PHOTO_DIR = '.wrangler/seed-photos'

type SeedDish = {
  name: string
  url: string | null
  // 何人分のレシピか(省くと2人分)
  servings?: number
  // 1行の文字で書き、画面と同じ関数(parseIngredientText)で名前・量・単位に分けて入れる
  ingredients: string[]
  memo: string | null
  // [何日前, わたしの★, パートナーの★, ゲストの★, コメント, 写真の色]
  logs: [number, number | null, number | null, number | null, string | null, string?][]
}

// 並び替えごとに先頭が変わるように振ってある
//   rating: 麻婆豆腐(平均5.0) / count: 鶏むね肉の照り焼き(7回) / stale: 肉じゃが(85日前)
//   回鍋肉は記録0件(未記録)で、どの並びでも末尾
//   写真は直近の記録を中心に7件。日別のカレンダーの今月にも写真のマスが出る
const seedDishes: SeedDish[] = [
  {
    name: '鶏むね肉の照り焼き',
    url: 'https://cookpad.com/jp/recipes/1234567',
    ingredients: ['鶏むね肉 1枚(300g)', '醤油 大さじ2', 'みりん 大さじ2', '砂糖 小さじ2', '片栗粉 適量'],
    memo: '片栗粉をまぶすとしっとり',
    logs: [
      [2, 4, 3, 4, null, '#c8743c'],
      [9, 3, 4, null, '少し甘め', '#d08a4a'],
      [17, 4, null, null, null],
      [26, 3, 3, null, null],
      [38, 4, 4, null, '定番'],
      [52, 3, null, null, null],
      [66, 4, 4, null, null],
    ],
  },
  {
    name: '豚の生姜焼き',
    url: 'https://www.youtube.com/watch?v=shogayaki',
    ingredients: ['豚ロース 200g', '生姜 1かけ', '玉ねぎ 1/2個', '醤油 大さじ2', 'みりん 大さじ2'],
    memo: null,
    logs: [
      [10, 4, 5, null, null, '#a0603a'],
      [31, 4, 4, null, null],
      [47, 5, null, null, '生姜多めが正解'],
      [73, 4, 4, null, null],
    ],
  },
  {
    name: '麻婆豆腐',
    url: 'https://www.instagram.com/reel/C0mapo0tofu/',
    ingredients: ['豆腐 1丁', '豚ひき肉 150g', '豆板醤 小さじ1', '甜麺醤 大さじ1', '長ねぎ 1/2本', '花椒 少々'],
    memo: '花椒は最後に',
    logs: [
      [6, 5, 5, 5, '花椒を多めにしたら最高', '#b8322a'],
      [34, 5, null, null, null],
      [61, 5, 5, null, null],
    ],
  },
  {
    name: '肉じゃが',
    url: 'https://www.kurashiru.com/recipes/nikujaga',
    servings: 4,
    ingredients: ['牛こま肉 200g', 'じゃがいも 4個', '玉ねぎ 1個', 'にんじん 1本', 'しらたき 1袋'],
    memo: null,
    logs: [
      [85, 5, 4, null, 'また作りたい', '#9a5a3a'],
      [89, 4, 5, null, null],
    ],
  },
  {
    name: '鮭のちゃんちゃん焼き',
    url: 'https://www.instagram.com/p/C0chanchan/',
    ingredients: ['鮭 2切れ', 'キャベツ 1/4個', 'しめじ 1パック', '味噌 大さじ2', 'バター 10g'],
    memo: null,
    logs: [
      [70, 4, 4, null, null],
      [80, null, 4, null, null],
    ],
  },
  {
    name: 'カレーライス',
    url: null,
    servings: 4,
    ingredients: ['豚こま肉 300g', 'じゃがいも 2個', 'にんじん 1本', '玉ねぎ 2個', 'カレールー 1/2箱'],
    memo: '翌日のほうがおいしい',
    logs: [
      [20, 4, 4, 4, null, '#c9a030'],
      [44, 4, 3, null, null],
      [58, 5, 4, null, null],
      [77, 4, null, null, null],
    ],
  },
  {
    name: '親子丼',
    url: 'https://youtu.be/oyakodon',
    ingredients: ['鶏もも肉 1枚', '卵 3個', '玉ねぎ 1/2個', 'めんつゆ 大さじ3'],
    memo: null,
    logs: [
      [40, 3, 3, 2, '卵が固まりすぎた'],
      [63, 3, null, null, null],
      [82, 3, 3, null, null],
    ],
  },
  {
    name: 'ナスの揚げびたし',
    url: 'https://cookpad.com/jp/recipes/7654321',
    ingredients: ['なす 3本', 'めんつゆ 100ml', '生姜 1かけ', '大葉 5枚'],
    memo: null,
    logs: [
      [55, 3, 4, null, null],
      [75, 3, null, null, null],
    ],
  },
  {
    name: '豚汁',
    url: null,
    servings: 4,
    ingredients: ['豚バラ肉 150g', '大根 5cm', 'にんじん 1/2本', 'ごぼう 1/2本', '豆腐 1/2丁', '味噌 大さじ4'],
    memo: null,
    logs: [
      [15, 4, 5, 3, null, '#8a6a4a'],
      [42, 4, 4, null, null],
      [68, 5, null, null, null],
    ],
  },
  {
    name: '回鍋肉',
    url: null,
    ingredients: ['豚バラ肉 200g', 'キャベツ 1/4個', 'ピーマン２個', '甜麺醤 大さじ1と1/2', '【合わせ調味料】', '塩こしょう 少々'],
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

// 作った人は記録の番号で振る。4件に1件は作った人なし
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
  `DELETE FROM log_ratings WHERE log_id IN (SELECT l.id FROM cook_logs l JOIN dishes d ON d.id = l.dish_id WHERE d.household_id = ${q(HOUSEHOLD)});`,
  `DELETE FROM cook_logs WHERE dish_id IN (SELECT id FROM dishes WHERE household_id = ${q(HOUSEHOLD)});`,
  `DELETE FROM dishes WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM members WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM households WHERE id = ${q(HOUSEHOLD)};`,
  `INSERT INTO households (id, name, created_at) VALUES (${q(HOUSEHOLD)}, 'わが家', 0);`,
  `INSERT INTO members (id, household_id, name, sort_order, created_at) VALUES ${MEMBERS.map(
    (m, i) => `(${q(m.id)}, ${q(HOUSEHOLD)}, ${q(m.name)}, 0, ${i})`,
  ).join(', ')};`,
  // 家の持ち主は最初のメンバー(わたし)
  `UPDATE households SET owner_member_id = ${q(MEMBERS[0]!.id)} WHERE id = ${q(HOUSEHOLD)};`,
]

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

rmSync(PHOTO_DIR, { recursive: true, force: true })
mkdirSync(PHOTO_DIR, { recursive: true })
const photoObjects: { key: string; file: string }[] = []

// 4:3 の横長。サムネイルも同じ色で、長辺だけ短くする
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
  for (const [ago, mine, partners, guests, comment, color] of dish.logs) {
    logCount++
    const logId = `l_demo_${String(logCount).padStart(2, '0')}`
    const photoKey = color ? writePhoto(logId, color) : null
    lines.push(
      `INSERT INTO cook_logs (id, dish_id, cooked_on, comment, photo_key, created_at) VALUES (${q(logId)}, ${q(dishId)}, ${q(daysAgo(ago))}, ${q(comment)}, ${q(photoKey)}, ${logCount});`,
    )
    const ratings = [mine, partners, guests]
      .map((rating, i) => [MEMBERS[i]!.id, rating] as const)
      .filter((r): r is readonly [string, number] => r[1] !== null)
    if (ratings.length === 0) throw new Error(`${dish.name} の記録に★がない`)
    lines.push(
      `INSERT INTO log_ratings (log_id, member_id, rating) VALUES ${ratings
        .map(([member, rating]) => `(${q(logId)}, ${q(member)}, ${rating})`)
        .join(', ')};`,
    )
    const cooks = cooksOf(logCount)
    if (cooks.length > 0) {
      lines.push(
        `INSERT INTO cook_log_cooks (log_id, member_id) VALUES ${cooks.map((member) => `(${q(logId)}, ${q(member)})`).join(', ')};`,
      )
    }
  }
})

if (seedDishes.length !== 10 || logCount !== 30) {
  throw new Error(`料理10件・記録30件のはずが ${seedDishes.length} 件・${logCount} 件`)
}

// 献立の予定。[id, 何日前(負なら先), 料理の番号, 人数, 結ぶ記録]
//   今日: 豚の生姜焼き / 明日: 回鍋肉(記録0件の料理) / 3日後の鮭・5日後の肉じゃが(3人分)
//   2日前の親子丼は作らなかった予定、6日前の麻婆豆腐はその日の記録と結んである
const seedPlans: [string, number, number, number, string | null][] = [
  ['p_demo_01', 0, 2, 2, null],
  ['p_demo_02', -1, 10, 2, null],
  ['p_demo_03', -3, 5, 2, null],
  ['p_demo_04', -5, 4, 3, null],
  ['p_demo_05', 2, 7, 2, null],
  ['p_demo_06', 6, 3, 2, 'l_demo_12'],
]
seedPlans.forEach(([id, ago, dish, servings, logId], i) => {
  const dishId = `d_demo_${String(dish).padStart(2, '0')}`
  lines.push(
    `INSERT INTO meal_plans (id, household_id, dish_id, planned_on, servings, cook_log_id, created_at) VALUES (${q(id)}, ${q(HOUSEHOLD)}, ${q(dishId)}, ${q(daysAgo(ago))}, ${servings}, ${q(logId)}, ${i});`,
  )
})

// 材料の key の区切り(\x01)は、SQL の文字には char(1) で書く
const sqlKey = (key: string) => q(key).replace(/\u0001/g, "' || char(1) || '")

// 買い物リストの印。予定の材料は予定から計算するので、印だけを入れる。[予定, 材料の名前, 単位, 量があるか, 印]
//   明日の回鍋肉の豚バラ肉は買った、塩こしょうは家にある
const seedMarks: [string, string, string | null, boolean, 'bought' | 'home'][] = [
  ['p_demo_02', '豚バラ肉', 'g', true, 'bought'],
  ['p_demo_02', '塩こしょう', '少々', false, 'home'],
]
seedMarks.forEach(([planId, name, unit, hasAmount, state], i) => {
  lines.push(
    `INSERT INTO shopping_marks (meal_plan_id, ingredient_key, state, updated_at) VALUES (${q(planId)}, ${sqlKey(lineKey(name, unit, hasAmount))}, ${q(state)}, ${i + 1});`,
  )
})

// 手で足した物。[名前, 買ったか]。時刻は固定の小さな値にして、何度流しても同じ並びにする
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

writeFileSync('.wrangler/seed.sql', `${lines.join('\n')}\n`)
writeFileSync(
  '.wrangler/seed-invite.txt',
  `デモの家の招待(24時間・1回だけ)\n  リンク: ${origin}/join?t=${invite.token}\n  コード: ${formatInviteCode(invite.code)}\n`,
)
writeFileSync('.wrangler/seed-photos.json', `${JSON.stringify(photoObjects, null, 2)}\n`)
console.log(
  `.wrangler/seed.sql: メンバー${MEMBERS.length}人・料理${seedDishes.length}件・記録${logCount}件・写真${photoObjects.length / 2}枚・予定${seedPlans.length}件・買い物の印${seedMarks.length}件・手で足した物${seedItems.length}品`,
)
