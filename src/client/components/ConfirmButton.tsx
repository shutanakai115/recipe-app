import { Show, createSignal, onSettled } from 'solid-js'
import { errorMessage, showNotice } from '../api'

const ARM_DELAY_MS = 400

export function ConfirmButton(props: {
  label: string
  confirmLabel: string
  onConfirm: () => Promise<unknown> | void
  class?: string
}) {
  const [armed, setArmed] = createSignal(false)
  const [ready, setReady] = createSignal(false)
  const [busy, setBusy] = createSignal(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let readyTimer: ReturnType<typeof setTimeout> | undefined

  onSettled(() => () => {
    clearTimeout(timer)
    clearTimeout(readyTimer)
  })

  const disarm = () => {
    clearTimeout(timer)
    clearTimeout(readyTimer)
    setArmed(false)
    setReady(false)
  }

  const arm = () => {
    setArmed(true)
    setReady(false)
    clearTimeout(timer)
    clearTimeout(readyTimer)
    readyTimer = setTimeout(() => setReady(true), ARM_DELAY_MS)
    timer = setTimeout(disarm, 8000)
  }

  const run = async () => {
    if (!ready() || busy()) return
    clearTimeout(timer)
    setBusy(true)
    try {
      await props.onConfirm()
    } catch (error) {
      showNotice(errorMessage(error))
    } finally {
      setBusy(false)
      disarm()
    }
  }

  return (
    <Show
      when={armed()}
      fallback={
        <button
          type="button"
          class={['min-h-11 rounded-full px-3 text-sm font-black text-accent active:bg-accent/10', props.class]}
          onClick={arm}
        >
          {props.label}
        </button>
      }
    >
      <span class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
        <button
          type="button"
          aria-disabled={!ready() || busy() ? 'true' : undefined}
          class={[
            'min-h-11 rounded-full border-2 border-ink bg-accent px-3 text-sm font-black text-surface shadow-hard-sm transition-opacity',
            { 'opacity-60': !ready() || busy() },
          ]}
          onClick={run}
        >
          {props.confirmLabel}
        </button>
        <button
          type="button"
          class="min-h-11 rounded-full px-3 text-sm font-bold text-ink/65 active:bg-ink/10"
          onClick={disarm}
        >
          やめる
        </button>
      </span>
    </Show>
  )
}
