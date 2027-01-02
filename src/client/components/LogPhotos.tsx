import { Show, createSignal, onSettled } from 'solid-js'
import { showNotice } from '../api'
import { type ResizedPhoto, resizePhoto, uploadLogPhoto } from '../photo-upload'
import { PhotoPicker } from './Photo'

type Photo = { resized: ResizedPhoto; preview: string }

export function usePhotos() {
  const [photos, setPhotos] = createSignal<Record<string, Photo>>({})
  const [busy, setBusy] = createSignal<string | null>(null)
  const drop = (key: string) =>
    setPhotos((prev) => {
      if (prev[key]) URL.revokeObjectURL(prev[key].preview)
      const { [key]: _, ...rest } = prev
      return rest
    })
  const pick = async (key: string, file: File) => {
    setBusy(key)
    try {
      const resized = await resizePhoto(file)
      drop(key)
      setPhotos((prev) => ({ ...prev, [key]: { resized, preview: URL.createObjectURL(resized.thumb) } }))
    } catch {
      showNotice('この画像は読めませんでした')
    } finally {
      setBusy(null)
    }
  }
  onSettled(() => () => Object.values(photos()).forEach((p) => URL.revokeObjectURL(p.preview)))
  const upload = async (pairs: { key: string; logId: string }[]) => {
    const failed = (
      await Promise.all(
        pairs.map(({ key, logId }) => {
          const photo = photos()[key]
          return photo ? uploadLogPhoto(logId, photo.resized, null).then(() => false, () => true) : false
        }),
      )
    ).some(Boolean)
    if (failed) showNotice('記録は保存しました。送れなかった写真は、記録のカードから付け直してください')
  }
  return { photos, busy, pick, drop, upload }
}

export function PhotoSlot(props: { photos: ReturnType<typeof usePhotos>; key: string; disabled: boolean; label?: string }) {
  const photo = () => props.photos.photos()[props.key]
  return (
    <div class="flex items-center gap-2">
      <Show when={photo()}>{(p) => <img src={p().preview} alt="" class="size-12 rounded-lg border-2 border-ink object-cover" />}</Show>
      <PhotoPicker
        label={props.photos.busy() === props.key ? '縮小しています…' : photo() ? '撮り直す' : (props.label ?? '写真を撮る')}
        disabled={props.disabled || props.photos.busy() !== null}
        onPick={(file) => void props.photos.pick(props.key, file)}
      />
      <Show when={photo()}>
        <button
          type="button"
          class="min-h-11 rounded-full px-2 text-sm font-bold text-ink/65 active:bg-ink/10"
          onClick={() => props.photos.drop(props.key)}
        >
          外す
        </button>
      </Show>
    </div>
  )
}
