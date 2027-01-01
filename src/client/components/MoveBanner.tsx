import { Show, createSignal } from 'solid-js'
import { errorMessage } from '../api'
import { type MoveOutcome, handoff, moveToNewHost, newHost } from '../move'
import { Button } from './Button'
import { InviteCode } from './Invite'

export function MoveBanner() {
  const [busy, setBusy] = createSignal(false)
  const [outcome, setOutcome] = createSignal<MoveOutcome | null>(null)

  const move = async () => {
    setBusy(true)
    setOutcome(null)
    try {
      setOutcome(await moveToNewHost())
    } catch (error) {
      setOutcome({ kind: 'blocked', reason: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  const blocked = () => {
    const current = outcome()
    return current?.kind === 'blocked' ? current.reason : null
  }
  const code = () => {
    const current = outcome()
    return current?.kind === 'code' ? current.code : null
  }

  const label = () => {
    if (busy()) return '準備しています…'
    if (handoff === 'link') return '新しいアドレスへ移る'
    return code() ? 'コードを出し直す' : '引っ越しのコードを出す'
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
        {handoff === 'code'
          ? `新しいアドレス(${newHost})でアイコンを作り直します。下のボタンで引っ越しのコードを出してください。`
          : `下のボタンで新しいアドレス(${newHost})に移ります。移った先でホーム画面に追加し直し、いまのアイコンは消してください。`}
      </p>
      <Show when={blocked()}>
        {(message) => <p class="text-sm font-black text-accent">{message()}</p>}
      </Show>
      <Show when={code()}>
        {(current) => (
          <div class="flex flex-col gap-3 rounded-xl border-2 border-ink bg-surface p-3" data-move-code>
            <InviteCode code={current()} />
            <p class="text-center text-xs">24時間のうちに1回だけ使えます</p>
            <ol class="list-decimal pl-5 text-sm leading-relaxed">
              <li>Safari で {newHost} を開く</li>
              <li>ホーム画面に追加する</li>
              <li>追加したアイコンを開いて、このコードを入れる</li>
              <li>入れたら、いまのアイコンを消す</li>
            </ol>
          </div>
        )}
      </Show>
      <Button variant="primary" disabled={busy()} onClick={() => void move()} class="self-start">
        {label()}
      </Button>
    </section>
  )
}
