import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { getDb } from '~/db/client'
import { ingredientReads } from '~/db/schema'
import { type PageDraft, completeDraft, readLinkPage } from '~/lib/dish-draft'
import { INGREDIENT_TEXT_MAX } from '~/lib/ingredient-reading'
import { ReadLimitError, takeRead } from '~/lib/read-quota'
import { publicHttpUrl } from '~/lib/recipe-import'
import { INGREDIENT_MODEL, INGREDIENT_READING_PROMPT, INGREDIENT_READING_SCHEMA } from '../ingredient-model'
import { type AppEnv, jsonBody, requireSession } from '../session'

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const TIMEOUT_MS = 5000
const MAX_PAGE_BYTES = 2 * 1024 * 1024
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_REDIRECTS = 3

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

async function fetchPage(url: string): Promise<PageDraft | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  const res = await fetchPublic(url, 'text/html,application/xhtml+xml', signal)
  if (!res || !/html/i.test(res.headers.get('Content-Type') ?? '')) return null
  const bytes = await readLimited(res, MAX_PAGE_BYTES)
  return bytes ? readLinkPage(new TextDecoder().decode(bytes), res.url || url) : null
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

async function askModel(text: string): Promise<string> {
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
  const content = (result as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]?.message?.content
  return typeof content === 'string' ? content : JSON.stringify(content ?? null)
}

const askWithinQuota = (householdId: string) => async (text: string) => {
  const db = getDb()
  const [usage] = await db.select().from(ingredientReads).where(eq(ingredientReads.householdId, householdId))
  const quota = takeRead(usage, Date.now())
  if (!quota.ok) throw new ReadLimitError(quota.limit)
  await db
    .insert(ingredientReads)
    .values({ householdId, ...quota.next })
    .onConflictDoUpdate({ target: ingredientReads.householdId, set: quota.next })
  return askModel(text)
}

export const importRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .post('/', jsonBody<UrlInput, UrlInput>(parseUrlInput), async (c) => {
    const page = await fetchPage(c.req.valid('json').url).catch(() => null)
    const draft = page && (await completeDraft(page, askWithinQuota(c.var.auth.householdId)))
    return c.json({ ok: true as const, draft }, 200)
  })
  // Browsers taint a canvas drawn from a cross-origin image, so the client cannot read it
  .post('/image', jsonBody<UrlInput, UrlInput>(parseUrlInput), async (c) => {
    const image = await fetchImage(c.req.valid('json').url).catch(() => null)
    if (!image) return c.json({ ok: false as const, error: '画像を取れませんでした' }, 404)
    return c.body(image.bytes, 200, { 'Content-Type': image.type })
  })
  .post('/ingredients', jsonBody<TextInput, TextInput>(parseTextInput), async (c) => {
    const content = await askWithinQuota(c.var.auth.householdId)(c.req.valid('json').text).catch((error: unknown) => {
      if (error instanceof ReadLimitError) return error
      console.warn('ingredient reading failed', error)
      return null
    })
    if (content instanceof ReadLimitError) {
      return c.json({ ok: false as const, error: '材料を読む回数の上限です', limit: content.limit }, 429)
    }
    if (content === null) return c.json({ ok: false as const, error: '材料を読めませんでした' }, 503)
    return c.json({ ok: true as const, content }, 200)
  })
