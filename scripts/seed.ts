// デモの家を作り直す SQL を .wrangler/seed.sql に書き出す。
// 先にデモの家の行を全部消してから入れるので、何度流しても同じ中身になる。
// 日付は流した日の「今日」から数えた日数で振る。
import { mkdirSync, writeFileSync } from 'node:fs'
import { hashPassphrase } from '../src/lib/auth-crypto.ts'

const HOUSEHOLD = 'hh_demo'
const ME = 'm_demo_1'
const PARTNER = 'm_demo_2'
const SALT = new Uint8Array(16).fill(7)

type SeedDish = {
  name: string
  url: string | null
  ingredients: string[]
  memo: string | null
  // [何日前, わたしの★, パートナーの★, コメント]
  logs: [number, number | null, number | null, string | null][]
}

// 並び替えごとに先頭が変わるように振ってある
//   rating: 麻婆豆腐(平均5.0) / count: 鶏むね肉の照り焼き(7回) / stale: 肉じゃが(85日前)
//   回鍋肉は記録0件(未記録)で、どの並びでも末尾
const seedDishes: SeedDish[] = [
  {
    name: '鶏むね肉の照り焼き',
    url: 'https://cookpad.com/jp/recipes/1234567',
    ingredients: ['鶏むね肉', '醤油', 'みりん', '砂糖', '片栗粉'],
    memo: '片栗粉をまぶすとしっとり',
    logs: [
      [2, 4, 3, null],
      [9, 3, 4, '少し甘め'],
      [17, 4, null, null],
      [26, 3, 3, null],
      [38, 4, 4, '定番'],
      [52, 3, null, null],
      [66, 4, 4, null],
    ],
  },
  {
    name: '豚の生姜焼き',
    url: 'https://www.youtube.com/watch?v=shogayaki',
    ingredients: ['豚ロース', '生姜', '玉ねぎ', '醤油', 'みりん'],
    memo: null,
    logs: [
      [10, 4, 5, null],
      [31, 4, 4, null],
      [47, 5, null, '生姜多めが正解'],
      [73, 4, 4, null],
    ],
  },
  {
    name: '麻婆豆腐',
    url: 'https://www.instagram.com/reel/C0mapo0tofu/',
    ingredients: ['豆腐', '豚ひき肉', '豆板醤', '甜麺醤', '長ねぎ', '花椒'],
    memo: '花椒は最後に',
    logs: [
      [6, 5, 5, '花椒を多めにしたら最高'],
      [34, 5, null, null],
      [61, 5, 5, null],
    ],
  },
  {
    name: '肉じゃが',
    url: 'https://www.kurashiru.com/recipes/nikujaga',
    ingredients: ['牛こま肉', 'じゃがいも', '玉ねぎ', 'にんじん', 'しらたき'],
    memo: null,
    logs: [
      [85, 5, 4, 'また作りたい'],
      [89, 4, 5, null],
    ],
  },
  {
    name: '鮭のちゃんちゃん焼き',
    url: 'https://www.instagram.com/p/C0chanchan/',
    ingredients: ['鮭', 'キャベツ', 'しめじ', '味噌', 'バター'],
    memo: null,
    logs: [
      [70, 4, 4, null],
      [80, null, 4, null],
    ],
  },
  {
    name: 'カレーライス',
    url: null,
    ingredients: ['豚こま肉', 'じゃがいも', 'にんじん', '玉ねぎ', 'カレールー'],
    memo: '翌日のほうがおいしい',
    logs: [
      [20, 4, 4, null],
      [44, 4, 3, null],
      [58, 5, 4, null],
      [77, 4, null, null],
    ],
  },
  {
    name: '親子丼',
    url: 'https://youtu.be/oyakodon',
    ingredients: ['鶏もも肉', '卵', '玉ねぎ', 'めんつゆ'],
    memo: null,
    logs: [
      [40, 3, 3, '卵が固まりすぎた'],
      [63, 3, null, null],
      [82, 3, 3, null],
    ],
  },
  {
    name: 'ナスの揚げびたし',
    url: 'https://cookpad.com/jp/recipes/7654321',
    ingredients: ['なす', 'めんつゆ', '生姜', '大葉'],
    memo: null,
    logs: [
      [55, 3, 4, null],
      [75, 3, null, null],
    ],
  },
  {
    name: '豚汁',
    url: null,
    ingredients: ['豚バラ肉', '大根', 'にんじん', 'ごぼう', '豆腐', '味噌'],
    memo: null,
    logs: [
      [15, 4, 5, null],
      [42, 4, 4, null],
      [68, 5, null, null],
    ],
  },
  {
    name: '回鍋肉',
    url: null,
    ingredients: ['豚バラ肉', 'キャベツ', 'ピーマン', '甜麺醤'],
    memo: 'まだ作っていない',
    logs: [],
  },
]

function q(value: string | number | null): string {
  if (value === null) return 'NULL'
  if (typeof value === 'number') return String(value)
  return `'${value.replace(/'/g, "''")}'`
}

function daysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const lines: string[] = [
  `DELETE FROM log_ratings WHERE log_id IN (SELECT l.id FROM cook_logs l JOIN dishes d ON d.id = l.dish_id WHERE d.household_id = ${q(HOUSEHOLD)});`,
  `DELETE FROM cook_logs WHERE dish_id IN (SELECT id FROM dishes WHERE household_id = ${q(HOUSEHOLD)});`,
  `DELETE FROM dishes WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM members WHERE household_id = ${q(HOUSEHOLD)};`,
  `DELETE FROM households WHERE id = ${q(HOUSEHOLD)};`,
  `INSERT INTO households (id, name, passphrase_hash, created_at) VALUES (${q(HOUSEHOLD)}, 'わが家', ${q(await hashPassphrase('demo', SALT))}, 0);`,
  `INSERT INTO members (id, household_id, name, sort_order, created_at) VALUES (${q(ME)}, ${q(HOUSEHOLD)}, 'わたし', 0, 0), (${q(PARTNER)}, ${q(HOUSEHOLD)}, 'パートナー', 1, 0);`,
]

let logCount = 0
seedDishes.forEach((dish, i) => {
  const dishId = `d_demo_${String(i + 1).padStart(2, '0')}`
  lines.push(
    `INSERT INTO dishes (id, household_id, name, reference_url, ingredients, memo, created_at) VALUES (${q(dishId)}, ${q(HOUSEHOLD)}, ${q(dish.name)}, ${q(dish.url)}, ${q(JSON.stringify(dish.ingredients))}, ${q(dish.memo)}, ${i});`,
  )
  for (const [ago, mine, partners, comment] of dish.logs) {
    logCount++
    const logId = `l_demo_${String(logCount).padStart(2, '0')}`
    lines.push(
      `INSERT INTO cook_logs (id, dish_id, cooked_on, comment, created_at) VALUES (${q(logId)}, ${q(dishId)}, ${q(daysAgo(ago))}, ${q(comment)}, ${logCount});`,
    )
    const ratings = [
      [ME, mine],
      [PARTNER, partners],
    ].filter((r): r is [string, number] => r[1] !== null)
    if (ratings.length === 0) throw new Error(`${dish.name} の記録に★がない`)
    lines.push(
      `INSERT INTO log_ratings (log_id, member_id, rating) VALUES ${ratings
        .map(([member, rating]) => `(${q(logId)}, ${q(member)}, ${rating})`)
        .join(', ')};`,
    )
  }
})

if (seedDishes.length !== 10 || logCount !== 30) {
  throw new Error(`料理10件・記録30件のはずが ${seedDishes.length} 件・${logCount} 件`)
}

mkdirSync('.wrangler', { recursive: true })
writeFileSync('.wrangler/seed.sql', `${lines.join('\n')}\n`)
console.log(`.wrangler/seed.sql: 料理${seedDishes.length}件・記録${logCount}件`)
