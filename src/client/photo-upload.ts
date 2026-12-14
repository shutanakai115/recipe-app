import { PHOTO_LONG_SIDE, THUMB_LONG_SIDE, fitWithin, photoUrl } from '~/lib/photos'
import { client, forgetPhotoCache, send } from './api'

// ブラウザでだけ動く。選んだ画像を縮小し、記録や料理に付ける・外す

export type ResizedPhoto = { full: Blob; thumb: Blob }

function drawJpeg(source: CanvasImageSource, width: number, height: number, maxSide: number) {
  const size = fitWithin(width, height, maxSide)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas が使えません')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, size.width, size.height)
  return new Promise<{ blob: Blob; canvas: HTMLCanvasElement }>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve({ blob, canvas }) : reject(new Error('JPEG にできませんでした'))),
      'image/jpeg',
      0.85,
    ),
  )
}

export async function resizePhoto(file: Blob): Promise<ResizedPhoto> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    // <img> は EXIF の向きを反映して読むので、縦に撮った写真も縦のまま描ける
    await img.decode()
    const full = await drawJpeg(img, img.naturalWidth, img.naturalHeight, PHOTO_LONG_SIDE)
    // サムネイルは縮小済みの本体から作る(大きな元画像から一気に縮めるより粗くならない)
    const thumb = await drawJpeg(full.canvas, full.canvas.width, full.canvas.height, THUMB_LONG_SIDE)
    return { full: full.blob, thumb: thumb.blob }
  } finally {
    URL.revokeObjectURL(url)
  }
}

// 付ける・差し替える・外すのどれも、前の写真の URL はこの端末のキャッシュから消す(サーバーは R2 から消している)
const photoUrls = (photoKey: string | null) =>
  photoKey ? [photoUrl(photoKey, 'full'), photoUrl(photoKey, 'thumb')] : []

export async function uploadLogPhoto(logId: string, photo: ResizedPhoto, previous: string | null) {
  await send(() =>
    client.api.logs[':id'].photo.$post({
      param: { id: logId },
      form: {
        photo: new File([photo.full], 'photo.jpg', { type: 'image/jpeg' }),
        thumb: new File([photo.thumb], 'thumb.jpg', { type: 'image/jpeg' }),
      },
    }),
  )
  await forgetPhotoCache(photoUrls(previous))
}

export async function removeLogPhoto(logId: string, previous: string | null) {
  await send(() => client.api.logs[':id'].photo.$delete({ param: { id: logId } }))
  await forgetPhotoCache(photoUrls(previous))
}

export async function uploadDishPhoto(dishId: string, photo: ResizedPhoto, previous: string | null) {
  await send(() =>
    client.api.dishes[':id'].photo.$post({
      param: { id: dishId },
      form: {
        photo: new File([photo.full], 'photo.jpg', { type: 'image/jpeg' }),
        thumb: new File([photo.thumb], 'thumb.jpg', { type: 'image/jpeg' }),
      },
    }),
  )
  await forgetPhotoCache(photoUrls(previous))
}

export async function removeDishPhoto(dishId: string, previous: string | null) {
  await send(() => client.api.dishes[':id'].photo.$delete({ param: { id: dishId } }))
  await forgetPhotoCache(photoUrls(previous))
}
