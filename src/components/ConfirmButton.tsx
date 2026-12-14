import { Show, createSignal, onSettled } from 'solid-js'

// 1回目で確認の表示に変わり、2回目で実行する。8秒触らなければ元に戻る
export function ConfirmButton(props: {
  label: string
  confirmLabel: string
  onConfirm: () => Promise<unknown> | void
  class?: string
}) {
  const [armed, setArmed] = createSignal(false)
  const [busy, setBusy] = createSignal(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  onSettled(() => () => clearTimeout(timer))

  const arm = () => {
    setArmed(true)
    clearTimeout(timer)
    timer = setTimeout(() => setArmed(false), 8000)
  }

  const run = async () => {
    clearTimeout(timer)
    setBusy(true)
    try {
      await props.onConfirm()
    } finally {
      setBusy(false)
      setArmed(false)
    }
  }

  return (
    <Show
      when={armed()}
      fallback={
        <button
          type="button"
          class={['rounded-lg px-3 py-2 text-sm text-red-600 active:bg-red-50', props.class]}
          onClick={arm}
        >
          {props.label}
        </button>
      }
    >
      <span class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
        <button
          type="button"
          class="rounded-lg px-3 py-2 text-sm text-stone-500 active:bg-stone-100"
          onClick={() => setArmed(false)}
        >
          やめる
        </button>
        <button
          type="button"
          disabled={busy()}
          class="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
          onClick={run}
        >
          {props.confirmLabel}
        </button>
      </span>
    </Show>
  )
}
