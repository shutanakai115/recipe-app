import { DISH_NAME_MAX } from './dishes'
import { INGREDIENTS_MAX, INGREDIENT_NAME_MAX, type Ingredient, parseIngredientLine } from './ingredients'
import { SERVINGS_MAX } from './plans'

// レシピのページから料理名・何人分・材料・代表の画像を読む。schema.org の Recipe(JSON-LD)があるページだけ。
// 取りに行くのは Worker(src/worker/recipe-import.ts)で、ここは受け取った HTML を読むだけ

export type ImportedRecipe = {
  name: string | null
  servings: number | null
  ingredients: Ingredient[]
  imageUrl: string | null
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const point = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole
    }
    return ENTITIES[code.toLowerCase()] ?? whole
  })
}

// JSON-LD の文字には HTML のタグや文字参照が混じっていることがある
const plainText = (text: string) =>
  decodeEntities(text.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

function* jsonLdBlocks(html: string): Generator<unknown> {
  const re = /<script\b[^>]*\btype\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi
  for (const match of html.matchAll(re)) {
    const body = match[1]!.replace(/^\s*(?:<!--|<!\[CDATA\[)/, '').replace(/(?:-->|\]\]>)\s*$/, '')
    try {
      yield JSON.parse(body)
    } catch {
      // 壊れた JSON-LD は飛ばして次を見る
    }
  }
}

// "Recipe"・["Recipe", "NewsArticle"]・"http://schema.org/Recipe" のどれも Recipe とみなす
function isRecipe(node: Record<string, unknown>): boolean {
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']]
  return types.some((t) => typeof t === 'string' && t.replace(/^.*[/:]/, '') === 'Recipe')
}

// 配列・@graph・mainEntity のように入れ子になっていても、最初の Recipe を探す
function findRecipeNode(value: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 6) return null
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findRecipeNode(item, depth + 1)
      if (found) return found
    }
    return null
  }
  if (!isRecord(value)) return null
  if (isRecipe(value)) return value
  for (const child of Object.values(value)) {
    if (typeof child !== 'object') continue
    const found = findRecipeNode(child, depth + 1)
    if (found) return found
  }
  return null
}

// recipeYield は "2人分"・"4 servings"・4・["2", "2人前"] などの形で来る。最初に読めた人数を使う。
// 「2〜3人分」は少ない方(量はその人数分として持ち、予定の人数に合わせて増やす)
export function readYield(value: unknown): number | null {
  for (const item of Array.isArray(value) ? value : [value]) {
    const n =
      typeof item === 'number'
        ? Math.round(item)
        : typeof item === 'string'
          ? Number(/\d+/.exec(item.normalize('NFKC'))?.[0] ?? NaN)
          : NaN
    if (Number.isInteger(n) && n >= 1 && n <= SERVINGS_MAX) return n
  }
  return null
}

function readName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const name = plainText(value).slice(0, DISH_NAME_MAX).trim()
  return name || null
}

function readIngredientLines(value: unknown): Ingredient[] {
  const lines = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\r?\n/) : []
  return lines
    .filter((line): line is string => typeof line === 'string')
    .map((line) => parseIngredientLine(plainText(line)))
    .filter((i): i is Ingredient => i !== null)
    .map((i) => ({ ...i, name: i.name.slice(0, INGREDIENT_NAME_MAX) }))
    .slice(0, INGREDIENTS_MAX)
}

function absoluteHttpUrl(raw: string, base: string): string | null {
  try {
    const url = new URL(decodeEntities(raw.trim()), base)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

// image は URL の文字・ImageObject・その配列のどれか。最初に読めたもの
function readImage(value: unknown, base: string): string | null {
  for (const item of Array.isArray(value) ? value : [value]) {
    const raw = typeof item === 'string' ? item : isRecord(item) ? (item.url ?? item.contentUrl) : null
    const url = typeof raw === 'string' ? absoluteHttpUrl(raw, base) : null
    if (url) return url
  }
  return null
}

function ogImage(html: string, base: string): string | null {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!/\bproperty\s*=\s*["']og:image["']/i.test(tag)) continue
    const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)
    const url = content ? absoluteHttpUrl(content[1] ?? content[2] ?? '', base) : null
    if (url) return url
  }
  return null
}

// Recipe が無いページは null(料理名も画像も入れない)
export function readRecipePage(html: string, pageUrl: string): ImportedRecipe | null {
  for (const block of jsonLdBlocks(html)) {
    const recipe = findRecipeNode(block)
    if (!recipe) continue
    return {
      name: readName(recipe.name),
      servings: readYield(recipe.recipeYield ?? recipe.yield),
      ingredients: readIngredientLines(recipe.recipeIngredient ?? recipe.ingredients),
      imageUrl: readImage(recipe.image, pageUrl) ?? ogImage(html, pageUrl),
    }
  }
  return null
}

// 取りに行ってよい URL か。http(s) の既定のポートで、名前で引ける公開のホストだけ。
// IP アドレスを直に書いたもの・localhost・社内向けの名前(.local・.internal など、点の無い名前)は断る
const PRIVATE_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home.arpa', '.corp', '.intranet']

export function publicHttpUrl(raw: string): URL | null {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password || url.port) return null
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (!host.includes('.') || host.startsWith('[')) return null
  if (/^[\d.]+$/.test(host)) return null
  if (PRIVATE_SUFFIXES.some((suffix) => host.endsWith(suffix))) return null
  return url
}
