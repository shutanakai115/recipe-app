import { Portal } from '@solidjs/web'
import { Show, createSignal } from 'solid-js'
import { photoUrl } from '~/lib/photos'
import { errorMessage } from '../api'
import { removeLogPhoto, resizePhoto, uploadLogPhoto } from '../photo-upload'
import { ConfirmButton } from './ConfirmButton'

export function PhotoThumb(props: { photoKey: string; alt: string; class?: string }) {
  const [open, setOpen] = createSignal(false)
  return (
    <>
      <button
        type="button"
        aria-label={`${props.alt}の写真を大きく見る`}
        class={['shrink-0 overflow-hidden rounded-lg bg-wall', props.class ?? 'size-14']}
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
        <Portal>
          <div
            role="dialog"
            aria-label={props.alt}
            class="fixed inset-0 z-40 flex items-center justify-center bg-ink/90 p-3"
            onClick={() => setOpen(false)}
          >
            <img
              src={photoUrl(props.photoKey, 'full')}
              alt={props.alt}
              class="max-h-full max-w-full rounded-xl border-[2.5px] border-surface object-contain"
            />
            <button
              type="button"
              class="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] min-h-11 rounded-full border-2 border-ink bg-surface px-4 text-sm font-black text-ink"
            >
              閉じる
            </button>
          </div>
        </Portal>
      </Show>
    </>
  )
}

// No capture attribute, so iOS offers both camera and photo library
export function PhotoPicker(props: {
  label: string
  disabled?: boolean
  class?: string
  onPick: (file: File) => void
}) {
  return (
    <label
      class={[
        'inline-flex min-h-11 cursor-pointer items-center text-sm font-black text-ink',
        props.class ?? 'rounded-full px-2 underline decoration-ink/40 decoration-2 underline-offset-4 active:bg-ink/10',
        { 'pointer-events-none opacity-50': !!props.disabled },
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

export function LogPhotoActions(props: { logId: string; photoKey: string | null }) {
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div class="mt-1 flex flex-wrap items-center gap-x-1">
      <PhotoPicker
        label={busy() ? '送っています…' : props.photoKey ? '写真を差し替える' : '写真を付ける'}
        disabled={busy()}
        onPick={(file) =>
          attempt(async () => uploadLogPhoto(props.logId, await resizePhoto(file), props.photoKey))
        }
      />
      <Show when={props.photoKey && !busy()}>
        <ConfirmButton
          label="写真を外す"
          confirmLabel="外す"
          class="px-2"
          onConfirm={() => attempt(() => removeLogPhoto(props.logId, props.photoKey))}
        />
      </Show>
      <Show when={error()}>{(message) => <p class="w-full text-xs font-black text-accent">{message()}</p>}</Show>
    </div>
  )
}
