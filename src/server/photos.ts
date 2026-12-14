import { env } from 'cloudflare:workers'
import { getDb } from '~/db/client'
import { cookLogs } from '~/db/schema'
import {
  MAX_PHOTO_BYTES,
  MAX_THUMB_BYTES,
  checkJpeg,
  newPhotoKey,
  parsePhotoPath,
  photoObjectKey,
  photoObjectKeys,
} from '~/lib/photos'
import { logInHousehold } from './queries'
import { currentHouseholdId } from './session'

const JPEG = { contentType: 'image/jpeg' }

// 写真のキーは家ごとに乱数が付くので、URL が変わらない限り中身も変わらない
const PHOTO_CACHE = 'private, max-age=31536000, immutable'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })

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

async function readJpeg(value: FormDataEntryValue | null, maxBytes: number) {
  if (!(value instanceof File)) return { ok: false as const, error: '写真がありません' }
  return checkJpeg(new Uint8Array(await value.arrayBuffer()), maxBytes)
}

// POST /api/logs/$logId/photo。multipart の photo(本体)と thumb(サムネイル)。付ける・差し替えるの両方
export async function handleUploadPhoto(request: Request, logId: string): Promise<Response> {
  const householdId = await currentHouseholdId()
  if (!householdId) return json(401, { ok: false, error: 'ログインしてください' })
  const db = getDb()
  const where = logInHousehold(db, householdId, logId)
  const [log] = await db.select({ id: cookLogs.id }).from(cookLogs).where(where)
  if (!log) return json(404, { ok: false, error: '記録が見つかりません' })

  const form = await request.formData().catch(() => null)
  const full = await readJpeg(form?.get('photo') ?? null, MAX_PHOTO_BYTES)
  if (!full.ok) return json(400, full)
  const thumb = await readJpeg(form?.get('thumb') ?? null, MAX_THUMB_BYTES)
  if (!thumb.ok) return json(400, thumb)

  const photoKey = newPhotoKey(householdId, logId, crypto.randomUUID())
  await Promise.all([
    env.PHOTOS.put(photoObjectKey(photoKey, 'full'), full.value, { httpMetadata: JPEG }),
    env.PHOTOS.put(photoObjectKey(photoKey, 'thumb'), thumb.value, { httpMetadata: JPEG }),
  ])
  // 前の写真の読み出しと差し替えを1つのバッチにして、同時に差し替えても前の写真を取りこぼさない
  const [before, updated] = await db.batch([
    db.select({ photoKey: cookLogs.photoKey }).from(cookLogs).where(where),
    db.update(cookLogs).set({ photoKey }).where(where).returning({ id: cookLogs.id }),
  ])
  if (updated.length === 0) {
    await deletePhotoObjects([photoKey])
    return json(404, { ok: false, error: '記録が見つかりません' })
  }
  await deletePhotoObjects([before[0]?.photoKey ?? null])
  return json(200, { ok: true, photoKey })
}

// DELETE /api/logs/$logId/photo。写真を外す(記録は残す)
export async function handleDeletePhoto(logId: string): Promise<Response> {
  const householdId = await currentHouseholdId()
  if (!householdId) return json(401, { ok: false, error: 'ログインしてください' })
  const db = getDb()
  const where = logInHousehold(db, householdId, logId)
  const [before, updated] = await db.batch([
    db.select({ photoKey: cookLogs.photoKey }).from(cookLogs).where(where),
    db.update(cookLogs).set({ photoKey: null }).where(where).returning({ id: cookLogs.id }),
  ])
  if (updated.length === 0) return json(404, { ok: false, error: '記録が見つかりません' })
  await deletePhotoObjects([before[0]?.photoKey ?? null])
  return json(200, { ok: true })
}

// GET /photos/<photo_key>/(full|thumb).jpg。Cookie の家の写真だけ返し、それ以外は無いのと同じ 404
export async function handleGetPhoto(request: Request, path: string): Promise<Response> {
  const parsed = parsePhotoPath(path)
  const householdId = await currentHouseholdId()
  if (!parsed || !householdId || parsed.householdId !== householdId) return notFound()
  const object = await env.PHOTOS.get(parsed.objectKey)
  if (!object) return notFound()
  const headers = new Headers({
    'Content-Type': object.httpMetadata?.contentType ?? 'image/jpeg',
    'Cache-Control': PHOTO_CACHE,
    ETag: object.httpEtag,
  })
  if (request.headers.get('If-None-Match') === object.httpEtag) {
    return new Response(null, { status: 304, headers })
  }
  return new Response(object.body, { headers })
}
