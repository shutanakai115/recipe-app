import type { IngredientSource, PageDraft } from './dish-draft'
import { DISH_NAME_MAX } from './dishes'
import { decodeEntities } from './html-text'
import { normalizeLink } from './link'
import { SERVINGS_MAX } from './plans'

// Recipe sites put HTML tags and entities inside JSON-LD strings.
const plainText = (text: string) =>
  decodeEntities(text.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

function* jsonLdBlocks(html: string): Generator<unknown> {
  const re = /<script\b[^>]*\btype\s*=\s*["']?application\/ld\+json[^>]*>([\s\S]*?)<\/script\s*>/gi
  for (const match of html.matchAll(re)) {
    const body = match[1]!.replace(/^\s*(?:<!--|<!\[CDATA\[)/, '').replace(/(?:-->|\]\]>)\s*$/, '')
    try {
      yield JSON.parse(body)
    } catch {
    }
  }
}

// @type may be a string, an array, or a full schema.org URL.
function isRecipe(node: Record<string, unknown>): boolean {
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']]
  return types.some((t) => /(?:^|[/:])Recipe$/.test(String(t)))
}

function findRecipeNode(value: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 6 || !isRecord(value)) return null
  if (isRecipe(value)) return value
  for (const child of Object.values(value)) {
    const found = findRecipeNode(child, depth + 1)
    if (found) return found
  }
  return null
}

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

function readIngredientLines(value: unknown): IngredientSource | null {
  const lines = Array.isArray(value) ? value : typeof value === 'string' ? value.split('\n') : []
  const text = lines
    .filter((line): line is string => typeof line === 'string')
    .map(plainText)
    .filter(Boolean)
    .join('\n')
  return text ? { from: 'lines', text } : null
}

export const RECIPE_STEPS_MAX = 3000

function* stepTexts(value: unknown, depth = 0): Generator<string> {
  if (depth > 6) return
  if (typeof value === 'string') yield* value.split(/\n|<br\s*\/?>/i)
  if (Array.isArray(value)) for (const item of value) yield* stepTexts(item, depth + 1)
  if (!isRecord(value)) return
  if (typeof value.text === 'string') yield value.text
  else if (value.itemListElement !== undefined) yield* stepTexts(value.itemListElement, depth + 1)
  else if (typeof value.name === 'string') yield value.name
}

function readSteps(value: unknown): string | null {
  const steps = [...stepTexts(value)].map(plainText).filter(Boolean)
  let memo = ''
  for (const [i, step] of steps.entries()) {
    const next = `${memo}${memo && '\n'}${i + 1}. ${step}`
    if (next.length > RECIPE_STEPS_MAX) return memo || next.slice(0, RECIPE_STEPS_MAX)
    memo = next
  }
  return memo || null
}

function absoluteHttpUrl(raw: string, base: string): string | null {
  const text = decodeEntities(raw)
  let url: URL
  try {
    url = new URL(text, base)
  } catch {
    return null
  }
  return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
}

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

// Kurashiru keeps an 800px rendition of its 400px Recipe image in the same folder and names that one in og:image
// Kurashiru's Recipe JSON-LD image is a 400px `_square_normal` thumbnail; its og:image is the 800px `_square_large`
const prefersOgImage = (pageUrl: string) => /(^|\.)kurashiru\.com$/.test(new URL(pageUrl).hostname)

export function readRecipePage(html: string, pageUrl: string): PageDraft | null {
  for (const block of jsonLdBlocks(html)) {
    const recipe = findRecipeNode(block)
    if (!recipe) continue
    const link = normalizeLink(pageUrl)
    return {
      name: readName(recipe.name),
      referenceUrl: link.ok ? link.url : null,
      tagIds: [],
      servings: readYield(recipe.recipeYield ?? recipe.yield),
      ingredientSource: readIngredientLines(recipe.recipeIngredient ?? recipe.ingredients),
      memo: readSteps(recipe.recipeInstructions),
      imageUrl: prefersOgImage(pageUrl)
        ? (ogImage(html, pageUrl) ?? readImage(recipe.image, pageUrl))
        : (readImage(recipe.image, pageUrl) ?? ogImage(html, pageUrl)),
      missingReason: null,
    }
  }
  return null
}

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
  const host = url.hostname.replace(/\.$/, '')
  if (!host.includes('.')) return null
  if (/^[\d.]+$/.test(host)) return null
  if (PRIVATE_SUFFIXES.some((suffix) => host.endsWith(suffix))) return null
  return url
}
