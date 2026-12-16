import { parseCsv } from './csv'
import { type DishDraft, completeDraft } from './dish-draft'
import { DISH_NAME_MAX } from './dishes'
import { linkFromText } from './link'
import { parseServings } from './plans'
import type { Tag } from './tags'

export const MUSE_COLUMNS = 'No,料理名,参考リンク,品目,人数,材料（2人分・1行に1食材）,メモ（手順・コツ）,元の人数,投稿者,要確認'

type Column = 'name' | 'link' | 'courses' | 'servings' | 'ingredients' | 'memo' | 'author' | 'reasons'

const HEADERS: Record<Column, RegExp> = {
  name: /^(?:料理名|メニュー名|レシピ名|料理)$/,
  link: /^(?:参考リンク|リンク|url|投稿url|投稿のurl)$/,
  courses: /^品目/,
  servings: /^人数/,
  ingredients: /^材料/,
  memo: /^(?:メモ|作り方|手順)/,
  author: /^投稿者/,
  reasons: /^要確認/,
}

const COLUMNS = Object.keys(HEADERS) as Column[]

type Columns = Record<Column, number>

function columnsOf(header: string[]): Columns {
  const at = Object.fromEntries(COLUMNS.map((c) => [c, -1])) as Columns
  header.forEach((cell, i) => {
    const text = cell.normalize('NFKC').replace(/\s/g, '').toLowerCase()
    const column = COLUMNS.find((c) => HEADERS[c].test(text))
    if (column && at[column] < 0) at[column] = i
  })
  return at
}

const FENCE = /```[^\n]*\n([\s\S]*?)```/g

function csvText(text: string): string {
  const blocks = [...text.matchAll(FENCE)].map((m) => m[1]!)
  return blocks.length > 0 ? blocks.join('\n') : text
}

const REASON_TEXTS: [reason: string, text: string][] = [
  ['人数不明のため元の分量', '何人分のレシピか書いてありませんでした。量は元のレシピのままです'],
  ['材料・分量が読み取れず要確認', '材料が足りないかもしれません。動画で確かめてください'],
  ['料理名は推定', '料理名は投稿から推して付けました'],
]

function reasonText(reason: string): string {
  const known = REASON_TEXTS.find(([r]) => reason.startsWith(r))
  let text = (known ? known[1] + reason.slice(known[0].length) : reason).replaceAll('要確認のため', 'はっきりしないため')
  while (text.includes('要確認')) text = text.replaceAll('要確認', '')
  return text
}

export type MemoParts = { reasons: string; memo: string; author: string }

export const authorOf = (text: string) => text.replace(/[@＠]/g, '').trim()

export function importedMemo({ reasons, memo, author }: MemoParts): string | null {
  const notes = reasons
    .split('／')
    .map((r) => reasonText(r.trim()))
    .filter(Boolean)
  const handle = authorOf(author)
  const sections = [
    notes.length > 0 ? ['【取り込みメモ】', ...notes.map((n) => `・${n}`)].join('\n') : '',
    memo.trim(),
    handle ? `【投稿者】@${handle}` : '',
  ].filter(Boolean)
  return sections.length > 0 ? sections.join('\n\n') : null
}

const UNKNOWN_AMOUNT = /分量記載なし|分量不明|記載なし|お好みの量/g

export const ingredientLines = (text: string) => text.replace(UNKNOWN_AMOUNT, '')

function servingsOf(text: string): number | null {
  const number = /\d+/.exec(text.normalize('NFKC'))
  const servings = number ? parseServings(Number(number[0])) : null
  return servings?.ok ? servings.value : null
}

function courseIds(text: string, courses: Pick<Tag, 'id' | 'name'>[]): string[] {
  const ids = text
    .split('・')
    .map((name) => courses.find((c) => c.name === name.trim())?.id)
    .filter((id): id is string => id !== undefined)
  return [...new Set(ids)]
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

export type MuseRow = { draft: DishDraft; author: string | null }

export type MuseRead = { ok: true; rows: MuseRow[] } | { ok: false; error: string }

const NO_HEADER = '料理名かリンクの列が見つかりませんでした。Muse の答えの CSV をそのまま貼ってください'
const NO_ROWS = 'CSV に料理の行がありませんでした'

export function readMuseCsv(text: string, courses: Pick<Tag, 'id' | 'name'>[]): MuseRead {
  const rows = parseCsv(csvText(text))
  const headerAt = rows.findIndex((row) => {
    const at = columnsOf(row)
    return at.name >= 0 || at.link >= 0
  })
  if (headerAt < 0) return { ok: false, error: NO_HEADER }
  const header = rows[headerAt]!
  const at = columnsOf(header)
  const sameAsHeader = (row: string[]) => row.join(',') === header.join(',')
  const read: MuseRow[] = []
  for (const row of rows.slice(headerAt + 1)) {
    if (sameAsHeader(row)) continue
    const cell = (column: Column) => row[at[column]] ?? ''
    const name = oneLine(cell('name')).slice(0, DISH_NAME_MAX).trim()
    const referenceUrl = linkFromText(cell('link'))?.url ?? null
    if (!name && !referenceUrl) continue
    const author = authorOf(cell('author'))
    const draft = completeDraft({
      name: name || null,
      referenceUrl,
      tagIds: courseIds(cell('courses'), courses),
      servings: servingsOf(cell('servings')),
      ingredientLines: ingredientLines(cell('ingredients')),
      memo: importedMemo({ reasons: cell('reasons'), memo: cell('memo'), author }),
      imageUrl: null,
      missingReason: null,
    })
    read.push({ draft, author: author || null })
  }
  return read.length > 0 ? { ok: true, rows: read } : { ok: false, error: NO_ROWS }
}

export function musePrompt(collection: string): string {
  const name = oneLine(collection)
  const source = name ? `Instagram で保存したコレクション「${name}」` : 'Instagram で保存した投稿'
  return [
    `${source}のリールと投稿から、料理を1品1行の CSV にしてください。`,
    '',
    '1行目は次の見出しにして、この順で列を並べてください。',
    MUSE_COLUMNS,
    '',
    '- 参考リンクには投稿の URL をそのまま入れてください',
    '- 1つの投稿に料理がいくつかあるときは、料理ごとに行を分けてください',
    '- 品目は 主食・主菜・副菜・汁物・デザート から選び、2つ以上なら「・」でつないでください',
    '- 材料は2人分に直し、セルの中で1行に1つずつ「名前 量」の形で書いてください。量が分からない材料も名前は書いてください',
    '- 書いていない材料を推測で足さないでください',
    '- 何人分のレシピか分からないときは量を元のままにし、要確認の列に「人数不明のため元の分量」と書いてください',
    '- 材料が読み取れなかった料理は、要確認の列に「材料・分量が読み取れず要確認」と書いてください',
    '- 料理名を投稿から推して付けたときは、要確認の列に「料理名は推定」と書いてください',
    '- 要確認の列に2つ以上書くときは「／」でつないでください',
    '- 投稿者の列には投稿したアカウントの名前を書いてください',
    '- 改行やカンマを含むセルは "" で囲んでください',
    '- CSV 全体を ``` のコードブロックに入れてください',
  ].join('\n')
}
