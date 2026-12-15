import { DISH_NAME_MAX } from './dishes'
import { decodeEntities } from './html-text'
import type { Ingredient } from './ingredients'
import { classifyLink } from './link'
import { type ImportedRecipe, publicHttpUrl, readRecipePage } from './recipe-import'

// リンクのページから読めたもの。Recipe のページなら材料まで、インスタの投稿なら料理名の候補・作り方・写真だけ
export type PageDraft = ImportedRecipe & { method: string | null }

function ogContent(html: string, property: string): string | null {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!tag.includes(`property="${property}"`)) continue
    const content = /\bcontent="([^"]*)"/.exec(tag)
    if (content) return decodeEntities(content[1]!)
  }
  return null
}

// インスタの og の文は「… on Instagram: "キャプション"」「123 likes, … : "キャプション".」の形で、キャプションは引用符の中
function caption(text: string | null): string | null {
  const start = text?.indexOf(': "') ?? -1
  return start < 0 ? null : text!.slice(start + 3, text!.lastIndexOf('"')).trim() || null
}

// キャプションの1行目からハッシュタグを除いたものを料理名の候補にする
function nameFrom(text: string): string | null {
  return text.split('\n')[0]!.replace(/#\S+/g, '').trim().slice(0, DISH_NAME_MAX).trim() || null
}

// インスタの投稿・リールのページ。og が1つも無ければ(ログイン画面が返ったとき) null
export function readInstagramPage(html: string): PageDraft | null {
  const text = caption(ogContent(html, 'og:description')) ?? caption(ogContent(html, 'og:title'))
  const image = ogContent(html, 'og:image')
  const imageUrl = image ? (publicHttpUrl(image)?.toString() ?? null) : null
  if (!text && !imageUrl) return null
  return { name: text && nameFrom(text), servings: null, ingredients: [], imageUrl, method: text }
}

// Recipe があればそれを読む。無ければ、インスタの投稿・リールだけ og から読む(ほかのサイトの og は料理名にしない)
export function readLinkPage(html: string, pageUrl: string): PageDraft | null {
  const recipe = readRecipePage(html, pageUrl)
  if (recipe) return { ...recipe, method: null }
  return classifyLink(pageUrl).kind.startsWith('instagram-') ? readInstagramPage(html) : null
}

// 下書きの今の中身
export type DraftState = {
  name: string
  method: string
  ingredientCount: number
  servingsTouched: boolean
  hasPhoto: boolean
}

export type DraftFill = {
  name?: string
  method?: string
  servings?: number
  ingredients?: Ingredient[]
  imageUrl?: string
}

// ページから読めたもの(空白だけの値は読めなかったとみなす)を、空の欄にだけ入れる。人数は材料を入れるときだけ、まだ人数を触っていなければ合わせる
export function fillDraft(state: DraftState, page: PageDraft): DraftFill {
  const fill: DraftFill = {}
  const name = page.name?.trim()
  const method = page.method?.trim()
  if (!state.name.trim() && name) fill.name = name
  if (!state.method.trim() && method) fill.method = method
  if (state.ingredientCount === 0 && page.ingredients.length > 0) {
    fill.ingredients = page.ingredients
    if (!state.servingsTouched && page.servings) fill.servings = page.servings
  }
  if (!state.hasPhoto && page.imageUrl) fill.imageUrl = page.imageUrl
  return fill
}
