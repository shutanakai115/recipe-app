import type { Validation } from './log-input'

// 写真はブラウザで縮小してから送る。長辺をこの長さに収めた JPEG を2つ(本体とサムネイル)
export const PHOTO_LONG_SIDE = 1600
export const THUMB_LONG_SIDE = 320
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024
export const MAX_THUMB_BYTES = 512 * 1024

export type PhotoSize = 'full' | 'thumb'

// cook_logs.photo_key は `<家 id>/<記録 id>/<乱数>`、dishes.photo_key は `<家 id>/<料理 id>/<乱数>`。
// 差し替えると乱数が変わるので、配信の URL も変わり、長いキャッシュを付けても古い写真が出ない
export function newPhotoKey(householdId: string, ownerId: string, nonce: string): string {
  return `${householdId}/${ownerId}/${nonce}`
}

export function photoObjectKey(photoKey: string, size: PhotoSize): string {
  return `${photoKey}/${size}.jpg`
}

export function photoObjectKeys(photoKey: string): string[] {
  return [photoObjectKey(photoKey, 'full'), photoObjectKey(photoKey, 'thumb')]
}

export function photoUrl(photoKey: string, size: PhotoSize): string {
  return `/photos/${photoObjectKey(photoKey, size)}`
}

const PHOTO_PATH_RE = /^([\w-]+)\/[\w-]+\/[\w-]+\/(?:full|thumb)\.jpg$/

// `/photos/` のあとのパスから、R2 のキーと持ち主の家を読む。形が違えば null
export function parsePhotoPath(path: string): { householdId: string; objectKey: string } | null {
  const match = PHOTO_PATH_RE.exec(path)
  return match ? { householdId: match[1]!, objectKey: path } : null
}

// 長辺を maxSide に収める。小さい画像は拡大しない
export function fitWithin(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
}

export function checkJpeg(bytes: Uint8Array, maxBytes: number): Validation<Uint8Array> {
  if (!isJpeg(bytes)) return { ok: false, error: '写真が読めませんでした' }
  if (bytes.length > maxBytes) return { ok: false, error: '写真が大きすぎます' }
  return { ok: true, value: bytes }
}
