import type { CropRect } from '~/lib/dish-draft'
import { PHOTO_LONG_SIDE, THUMB_LONG_SIDE, fitWithin, photoUrl } from '~/lib/photos'
import { client, forgetPhotoCache, send } from './api'

export type ResizedPhoto = { full: Blob; thumb: Blob }

function drawJpeg(source: CanvasImageSource, width: number, height: number, maxSide: number, crop: CropRect | null = null) {
  const area = crop ? { x: crop.x, y: crop.y, width: crop.size, height: crop.size } : { x: 0, y: 0, width, height }
  const size = fitWithin(area.width, area.height, maxSide)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas が使えません')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, area.x, area.y, area.width, area.height, 0, 0, size.width, size.height)
  return new Promise<{ blob: Blob; canvas: HTMLCanvasElement }>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve({ blob, canvas }) : reject(new Error('JPEG にできませんでした'))),
      'image/jpeg',
      0.85,
    ),
  )
}

export async function resizePhoto(
  file: Blob,
  cropFor: (width: number, height: number) => CropRect | null = () => null,
): Promise<ResizedPhoto> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    // <img> decoding applies EXIF orientation, so portrait photos draw upright
    await img.decode()
    const full = await drawJpeg(
      img,
      img.naturalWidth,
      img.naturalHeight,
      PHOTO_LONG_SIDE,
      cropFor(img.naturalWidth, img.naturalHeight),
    )
    // Canvas downscaling straight from a large image looks coarser than from the shrunk one
    const thumb = await drawJpeg(full.canvas, full.canvas.width, full.canvas.height, THUMB_LONG_SIDE)
    return { full: full.blob, thumb: thumb.blob }
  } finally {
    URL.revokeObjectURL(url)
  }
}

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
