import { env } from 'cloudflare:workers'
import { Hono } from 'hono'
import { INGREDIENT_TEXT_MAX, readIngredientText } from '~/lib/ingredient-reading'
import { type ImportedRecipe, publicHttpUrl, readRecipePage } from '~/lib/recipe-import'
import { INGREDIENT_MODEL, INGREDIENT_READING_PROMPT, INGREDIENT_READING_SCHEMA } from '../ingredient-model'
import { type AppEnv, jsonBody, requireSession } from '../session'

// リンクのページを取りに行く。利用者の情報(Cookie など)は送らず、ブラウザとして普通の名前で名乗る
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const TIMEOUT_MS = 5000
const MAX_PAGE_BYTES = 2 * 1024 * 1024
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_REDIRECTS = 3

// 転送先も毎回 publicHttpUrl で確かめる(公開のページから社内のアドレスへ転送されても行かない)
async function fetchPublic(raw: string, accept: string, signal: AbortSignal): Promise<Response | null> {
  let url = publicHttpUrl(raw)
  for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: accept, 'Accept-Language': 'ja,en;q=0.8' },
      redirect: 'manual',
      signal,
    })
    const location = res.headers.get('Location')
    if (res.status < 300 || res.status >= 400 || !location) return res.ok ? res : null
    await res.body?.cancel()
    url = publicHttpUrl(new URL(location, url).toString())
  }
  return null
}

// 上限を超えたら読むのをやめる
async function readLimited(res: Response, maxBytes: number): Promise<ArrayBuffer | null> {
  if (Number(res.headers.get('Content-Length') ?? 0) > maxBytes) {
    await res.body?.cancel()
    return null
  }
  const reader = res.body?.getReader()
  if (!reader) return null
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes.buffer
}

async function fetchRecipe(url: string): Promise<ImportedRecipe | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  const res = await fetchPublic(url, 'text/html,application/xhtml+xml', signal)
  if (!res || !/html/i.test(res.headers.get('Content-Type') ?? '')) return null
  const bytes = await readLimited(res, MAX_PAGE_BYTES)
  return bytes ? readRecipePage(new TextDecoder().decode(bytes), res.url || url) : null
}

async function fetchImage(url: string): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  const res = await fetchPublic(url, 'image/*', signal)
  const type = res?.headers.get('Content-Type') ?? ''
  if (!res || !/^image\//i.test(type)) return null
  const bytes = await readLimited(res, MAX_IMAGE_BYTES)
  return bytes ? { bytes, type } : null
}

type UrlInput = { url: string }

const parseUrlInput = (raw: unknown) => {
  const url = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).url : undefined
  return typeof url === 'string' && url.length <= 2000
    ? { ok: true as const, value: { url } }
    : { ok: false as const, error: 'リンクが読めませんでした' }
}

type TextInput = { text: string }

const parseTextInput = (raw: unknown) => {
  const text = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).text : undefined
  if (typeof text !== 'string' || !text.trim()) return { ok: false as const, error: '材料の文がありません' }
  if (text.length > INGREDIENT_TEXT_MAX) return { ok: false as const, error: `${INGREDIENT_TEXT_MAX}文字までです` }
  return { ok: true as const, value: { text } }
}

// 返事の本文(JSON の文字)を返す。無料枠切れ・時間切れは投げて、呼んだ側がルールのパーサーに戻す
async function askModel(text: string): Promise<unknown> {
  const result = await env.AI.run(
    INGREDIENT_MODEL,
    {
      messages: [
        { role: 'system', content: INGREDIENT_READING_PROMPT },
        { role: 'user', content: text },
      ],
      max_tokens: 1500,
      temperature: 0,
      reasoning_effort: 'low',
      response_format: { type: 'json_schema', json_schema: { name: 'ingredients', schema: INGREDIENT_READING_SCHEMA } },
    },
    { signal: AbortSignal.timeout(TIMEOUT_MS * 2) },
  )
  return (result as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]?.message?.content
}

// 取れないサイト(Recipe の無いページ・ログインが要るページ・社内のアドレス・時間切れ)は、どれも「取れなかった」と同じ形で返す。
// GET にすると Service Worker が API の内容として残すので、どちらも POST
export const importRoutes = new Hono<AppEnv>()
  .use(requireSession)
  // ページの Recipe。取れなければ recipe: null
  .post('/', jsonBody<UrlInput, UrlInput>(parseUrlInput), async (c) => {
    const recipe = await fetchRecipe(c.req.valid('json').url).catch(() => null)
    return c.json({ ok: true as const, recipe }, 200)
  })
  // Recipe の画像の中身。画面で縮小してから、料理の写真として送り直す(画面からは別のサイトの画像を canvas で読めないため)
  .post('/image', jsonBody<UrlInput, UrlInput>(parseUrlInput), async (c) => {
    const image = await fetchImage(c.req.valid('json').url).catch(() => null)
    if (!image) return c.json({ ok: false as const, error: '画像を取れませんでした' }, 404)
    return c.body(image.bytes, 200, { 'Content-Type': image.type })
  })
  // 材料の入力欄の文を名前・量・単位に分ける。LLM が使えないときはルールのパーサーで分けた結果を返す
  .post('/ingredients', jsonBody<TextInput, TextInput>(parseTextInput), async (c) => {
    const result = await readIngredientText(c.req.valid('json').text, (text) =>
      askModel(text).catch((error: unknown) => {
        console.warn('ingredient reading failed', error)
        throw error
      }),
    )
    if (!result.ok) console.warn('ingredient reading gave up:', result.reason)
    else if (result.dropped.length > 0) console.warn('ingredient reading dropped rows not in the text:', result.dropped.length)
    // 読めなければ read は null。画面は行を足さず、文を残して知らせる
    const read = result.ok ? { ingredients: result.ingredients, dropped: result.dropped, leftover: result.leftover } : null
    return c.json({ ok: true as const, read }, 200)
  })
