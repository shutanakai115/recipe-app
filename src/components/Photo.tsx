import { useRouter } from '@tanstack/solid-router'
import { Show, createSignal } from 'solid-js'
import { ConfirmButton } from '~/components/ConfirmButton'
import { removeLogPhoto, resizePhoto, uploadLogPhoto } from '~/lib/photo-upload'
import { photoUrl } from '~/lib/photos'

// サムネイル。タップで大きな写真を重ねて出し、どこかをタップすると閉じる
export function PhotoThumb(props: { photoKey: string; alt: string; class?: string }) {
  const [open, setOpen] = createSignal(false)
  return (
    <>
      <button
        type="button"
        aria-label={`${props.alt}の写真を大きく見る`}
        class={['shrink-0 overflow-hidden rounded-lg bg-stone-200', props.class ?? 'size-14']}
        onClick={() => setOpen(true)}
      >
        <img
          src={photoUrl(props.photoKey, 'thumb')}
          alt={props.alt}
          loading="lazy"
          class="size-full object-cover"
        />
      </button>
      <Show when={open()}>
        <div
          role="dialog"
          aria-label={props.alt}
          class="fixed inset-0 z-30 flex items-center justify-center bg-black/85 p-3"
          onClick={() => setOpen(false)}
        >
          <img
            src={photoUrl(props.photoKey, 'full')}
            alt={props.alt}
            class="max-h-full max-w-full rounded-lg object-contain"
          />
          <button
            type="button"
            class="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] rounded-full bg-white/90 px-3 py-1.5 text-sm"
          >
            閉じる
          </button>
        </div>
      </Show>
    </>
  )
}

// 写真を選ぶボタン。capture は付けない(iOS でカメラかライブラリかを選べるように)
export function PhotoPicker(props: { label: string; disabled?: boolean; onPick: (file: File) => void }) {
  return (
    <label
      class={[
        'inline-flex cursor-pointer items-center rounded-lg px-2 py-1.5 text-sm font-medium text-brand-600 active:bg-brand-50',
        props.disabled ? 'pointer-events-none opacity-50' : '',
      ]}
    >
      <input
        type="file"
        accept="image/*"
        class="sr-only"
        disabled={props.disabled}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file) props.onPick(file)
        }}
      />
      {props.label}
    </label>
  )
}

// 保存済みの記録の写真を付ける・差し替える・外す
export function LogPhotoActions(props: { logId: string; photoKey: string | null }) {
  const router = useRouter()
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await router.invalidate()
    } catch (e) {
      setError(e instanceof Error ? e.message : '写真を送れませんでした')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div class="mt-1 flex flex-wrap items-center gap-x-1">
      <PhotoPicker
        label={busy() ? '送っています…' : props.photoKey ? '写真を差し替える' : '＋ 写真'}
        disabled={busy()}
        onPick={(file) => attempt(async () => uploadLogPhoto(props.logId, await resizePhoto(file)))}
      />
      <Show when={props.photoKey && !busy()}>
        <ConfirmButton
          label="写真を外す"
          confirmLabel="外す"
          class="px-2 py-1.5"
          onConfirm={() => attempt(() => removeLogPhoto(props.logId))}
        />
      </Show>
      <Show when={error()}>{(message) => <p class="w-full text-xs text-red-600">{message()}</p>}</Show>
    </div>
  )
}
