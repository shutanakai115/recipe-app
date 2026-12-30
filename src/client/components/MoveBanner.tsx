import { Show, createSignal } from 'solid-js'
import { errorMessage } from '../api'
import { moveToNewHost } from '../move'
import { Button } from './Button'

export function MoveBanner() {
  const [busy, setBusy] = createSignal(false)
  const [blocked, setBlocked] = createSignal<string | null>(null)

  const move = async () => {
    setBusy(true)
    setBlocked(null)
    try {
      setBlocked(await moveToNewHost())
    } catch (error) {
      setBlocked(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-labelledby="move-banner-title"
      class="mx-4 mt-3 flex flex-col gap-2 rounded-2xl border-[2.5px] border-ink bg-highlight px-4 py-3 text-ink shadow-hard-sm"
    >
      <h2 id="move-banner-title" class="font-display text-base">
        uMaクッキングに引っ越しました
      </h2>
      <p class="text-sm leading-relaxed">
        下のボタンで新しいアドレス(cooking.uwagoto.com)に移ります。開いた画面は Safari
        で開き直してホーム画面に追加し、いまのアイコンは消してください。
      </p>
      <Show when={blocked()}>
        {(message) => <p class="text-sm font-black text-accent">{message()}</p>}
      </Show>
      <Button variant="primary" disabled={busy()} onClick={() => void move()} class="self-start">
        {busy() ? '準備しています…' : '新しいアドレスへ移る'}
      </Button>
    </section>
  )
}
