import { DISH_NAME_MAX } from './dishes'
import { decodeEntities } from './html-text'
import { INGREDIENTS_MAX, INGREDIENT_NAME_MAX, type Ingredient, parseIngredientText } from './ingredients'
import { classifyLink, normalizeLink } from './link'
import { publicHttpUrl, readRecipePage } from './recipe-import'

export type MissingReason = 'cookpad-without-recipe'

export type DishDraft = {
  name: string | null
  referenceUrl: string | null
  tagIds: string[]
  servings: number | null
  ingredients: Ingredient[]
  memo: string | null
  imageUrl: string | null
  missingReason: MissingReason | null
}

export type PageDraft = Omit<DishDraft, 'ingredients'> & { ingredientLines: string | null }

export const EMPTY_DRAFT: DishDraft = {
  name: null,
  referenceUrl: null,
  tagIds: [],
  servings: null,
  ingredients: [],
  memo: null,
  imageUrl: null,
  missingReason: null,
}

function ogContent(html: string, property: string): string | null {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!tag.includes(`property="${property}"`)) continue
    const content = /\bcontent="([^"]*)"/.exec(tag)
    if (content) return decodeEntities(content[1]!)
  }
  return null
}

const cappedName = (text: string) => text.trim().slice(0, DISH_NAME_MAX).trim() || null

function ogImageUrl(html: string): string | null {
  const image = ogContent(html, 'og:image')
  return image ? (publicHttpUrl(image)?.toString() ?? null) : null
}

// Cookpad's og:title reads `<dish> by <author>`; the author's part may hold `｜<blog name>`.
function cookpadName(title: string): string {
  const by = title.lastIndexOf(' by ')
  return by >= 0 ? title.slice(0, by) : title.split('｜')[0]!
}

function readCookpadPage(html: string, pageUrl: string): PageDraft | null {
  const title = ogContent(html, 'og:title')
  const name = title && cappedName(cookpadName(title))
  const imageUrl = ogImageUrl(html)
  if (!name && !imageUrl) return null
  const link = normalizeLink(pageUrl)
  return {
    name,
    referenceUrl: link.ok ? link.url : null,
    tagIds: [],
    servings: null,
    ingredientLines: null,
    memo: null,
    imageUrl,
    missingReason: 'cookpad-without-recipe',
  }
}

const COOKPAD_RECIPE_PATH = /^\/jp\/recipes\/\d/

// Logged-out requests to Instagram get a script-only page with no og tags or caption
export const fetchesLinkPage = (url: string) => !classifyLink(url).kind.startsWith('instagram-')

export function readLinkPage(html: string, pageUrl: string): PageDraft | null {
  const recipe = readRecipePage(html, pageUrl)
  if (recipe) return recipe
  if (classifyLink(pageUrl).kind === 'cookpad' && COOKPAD_RECIPE_PATH.test(new URL(pageUrl).pathname)) return readCookpadPage(html, pageUrl)
  return null
}

export function completeDraft({ ingredientLines, ...page }: PageDraft): DishDraft {
  const ingredients = ingredientLines ? parseIngredientText(ingredientLines) : []
  return {
    ...page,
    ingredients: ingredients.slice(0, INGREDIENTS_MAX).map((i) => ({ ...i, name: i.name.slice(0, INGREDIENT_NAME_MAX) })),
  }
}

export type DraftState = {
  referenceUrl: string
  name: string
  memo: string
  tagCount: number
  ingredientCount: number
  servingsTouched: boolean
  hasPhoto: boolean
}

export type DraftFill = {
  referenceUrl?: string
  name?: string
  memo?: string
  tagIds?: string[]
  servings?: number
  ingredients?: Ingredient[]
  imageUrl?: string
}

export function fillDraft(state: DraftState, draft: DishDraft): DraftFill {
  const fill: DraftFill = {}
  const referenceUrl = draft.referenceUrl?.trim()
  const name = draft.name?.trim()
  const memo = draft.memo?.trim()
  if (!state.referenceUrl.trim() && referenceUrl) fill.referenceUrl = referenceUrl
  if (!state.name.trim() && name) fill.name = name
  if (!state.memo.trim() && memo) fill.memo = memo
  if (state.tagCount === 0 && draft.tagIds.length > 0) fill.tagIds = draft.tagIds
  if (state.ingredientCount === 0 && draft.ingredients.length > 0) {
    fill.ingredients = draft.ingredients
    if (!state.servingsTouched && draft.servings) fill.servings = draft.servings
  }
  if (!state.hasPhoto && draft.imageUrl) fill.imageUrl = draft.imageUrl
  return fill
}

export type RegisteredDish = { id: string; name: string; referenceUrl: string | null }

const sameText = (text: string) => text.replace(/\s+/g, ' ').trim()

const cleanLink = (raw: string) => {
  const link = normalizeLink(raw)
  return link.ok ? link.url : null
}

export function findRegistered(dishes: RegisteredDish[], link: string, name: string): { id: string; name: string }[] {
  const target = cleanLink(link)
  if (target === null) return []
  const wanted = sameText(name)
  return dishes
    .filter((dish) => {
      const named = sameText(dish.name)
      return cleanLink(dish.referenceUrl ?? '') === target && (!wanted || !named || named === wanted)
    })
    .map(({ id, name }) => ({ id, name }))
}

export type CropRect = { x: number; y: number; size: number }

// Cookpad's og-image is a 1200x628 share card: the dish photo fills the left square, the title and author the right
export function photoCrop(imageUrl: string, width: number, height: number): CropRect | null {
  if (publicHttpUrl(imageUrl)?.hostname !== 'og-image.cookpad.com' || width <= height * 1.5) return null
  const inset = Math.round(height * 0.05)
  return { x: inset, y: inset, size: height - inset * 2 }
}
