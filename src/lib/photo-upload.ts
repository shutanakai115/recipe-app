import { PHOTO_LONG_SIDE, THUMB_LONG_SIDE, fitWithin } from './photos'

// ブラウザでだけ動く。選んだ画像を縮小し、記録に付ける・外す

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

async function errorOf(res: Response) {
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  return new Error(body?.error ?? '写真を送れませんでした')
}

export async function uploadLogPhoto(logId: string, photo: ResizedPhoto) {
  const form = new FormData()
  form.append('photo', photo.full, 'photo.jpg')
  form.append('thumb', photo.thumb, 'thumb.jpg')
  const res = await fetch(`/api/logs/${encodeURIComponent(logId)}/photo`, {
    method: 'POST',
    body: form,
  })
  if (!res.ok) throw await errorOf(res)
}

export async function removeLogPhoto(logId: string) {
  const res = await fetch(`/api/logs/${encodeURIComponent(logId)}/photo`, { method: 'DELETE' })
  if (!res.ok) throw await errorOf(res)
}
