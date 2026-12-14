import { Show, createSignal, onSettled } from 'solid-js'
import { errorMessage, showNotice } from '../api'

// 確認が出てから押せるようになるまでの時間。連打で確認を飛ばさないため
const ARM_DELAY_MS = 400

// 1回目で確認の表示に変わり、2回目で実行する。8秒触らなければ元に戻る。
// 確定は出てから400ms押せない。行の右端に置けば、1回目を押した位置には「やめる」が来る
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
          class={['min-h-11 rounded-lg px-3 text-sm text-red-600 active:bg-red-50', props.class]}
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
            'min-h-11 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white transition-opacity',
            { 'opacity-60': !ready() || busy() },
          ]}
          onClick={run}
        >
          {props.confirmLabel}
        </button>
        <button
          type="button"
          class="min-h-11 rounded-lg px-3 text-sm text-stone-500 active:bg-stone-100"
          onClick={disarm}
        >
          やめる
        </button>
      </span>
    </Show>
  )
}
