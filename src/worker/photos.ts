import { env } from 'cloudflare:workers'
import { Hono, type MiddlewareHandler } from 'hono'
import { validator } from 'hono/validator'
import {
  MAX_PHOTO_BYTES,
  MAX_THUMB_BYTES,
  checkJpeg,
  newPhotoKey,
  parsePhotoPath,
  photoObjectKey,
  photoObjectKeys,
} from '~/lib/photos'
import { type AppEnv, readSession } from './session'

const JPEG = { contentType: 'image/jpeg' }

// 写真のキーは家ごとに乱数が付くので、URL が変わらない限り中身も変わらない
const PHOTO_CACHE = 'private, max-age=31536000, immutable'

const notFound = () =>
  new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } })

// DB の行を消したあとに呼ぶ。R2 の削除に失敗しても行はもう無いので、残った物は記録だけ残す
export async function deletePhotoObjects(photoKeys: (string | null)[]) {
  const keys = photoKeys.flatMap((key) => (key ? photoObjectKeys(key) : []))
  if (keys.length === 0) return
  try {
    for (let i = 0; i < keys.length; i += 1000) await env.PHOTOS.delete(keys.slice(i, i + 1000))
  } catch (error) {
    console.error('R2 の写真を消せませんでした', keys, error)
  }
}

export async function putPhoto(
  householdId: string,
  ownerId: string,
  full: Uint8Array,
  thumb: Uint8Array,
): Promise<string> {
  const photoKey = newPhotoKey(householdId, ownerId, crypto.randomUUID())
  await Promise.all([
    env.PHOTOS.put(photoObjectKey(photoKey, 'full'), full, { httpMetadata: JPEG }),
    env.PHOTOS.put(photoObjectKey(photoKey, 'thumb'), thumb, { httpMetadata: JPEG }),
  ])
  return photoKey
}

async function readJpeg(value: unknown, maxBytes: number) {
  const file = Array.isArray(value) ? value[0] : value
  if (!(file instanceof File)) return { ok: false as const, error: '写真がありません' }
  return checkJpeg(new Uint8Array(await file.arrayBuffer()), maxBytes)
}

// multipart の photo(本体)と thumb(サムネイル)。どちらも JPEG で、大きさの上限を超えないこと
export const photoForm = validator('form', async (form, c) => {
  const full = await readJpeg(form.photo, MAX_PHOTO_BYTES)
  if (!full.ok) return c.json({ ok: false as const, error: full.error }, 400)
  const thumb = await readJpeg(form.thumb, MAX_THUMB_BYTES)
  if (!thumb.ok) return c.json({ ok: false as const, error: thumb.error }, 400)
  return { full: full.value, thumb: thumb.value }
}) as unknown as MiddlewareHandler<
  AppEnv,
  string,
  { in: { form: { photo: File; thumb: File } }; out: { form: { full: Uint8Array; thumb: Uint8Array } } }
>

// GET /photos/<photo_key>/(full|thumb).jpg。Cookie の家の写真だけ返し、それ以外は無いのと同じ 404
export const photoFileRoutes = new Hono<AppEnv>().get('/*', async (c) => {
  const parsed = parsePhotoPath(c.req.path.replace(/^\/photos\//, ''))
  if (!parsed) return notFound()
  const auth = await readSession(c)
  if (!auth || parsed.householdId !== auth.householdId) return notFound()
  const object = await env.PHOTOS.get(parsed.objectKey)
  if (!object) return notFound()
  // c.body で返し、readSession が延ばした Cookie も一緒に送る
  const headers = {
    'Content-Type': object.httpMetadata?.contentType ?? 'image/jpeg',
    'Cache-Control': PHOTO_CACHE,
    ETag: object.httpEtag,
  }
  if (c.req.header('If-None-Match') === object.httpEtag) return c.body(null, 304, headers)
  return c.body(object.body, 200, headers)
})
