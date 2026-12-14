import { Show, createSignal } from 'solid-js'
import { normalizeInviteCode } from '~/lib/auth'
import { type InvitePreview, errorMessage, lookupInviteCode } from '../api'
import { JoinFlow } from '../components/JoinFlow'

// 未ログインの画面。招待リンクを開くか、ホーム画面のアプリなら招待のコードを入れる
export function SignedOutPage() {
  const [draft, setDraft] = createSignal('')
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const [found, setFound] = createSignal<{ code: string; preview: InvitePreview } | null>(null)

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    const code = normalizeInviteCode(draft())
    if (!code) {
      setError('コードは8文字です(ハイフンは入れなくてもよい)')
      return
    }
    setBusy(true)
    setError(null)
    try {
      setFound({ code, preview: await lookupInviteCode(code) })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <p class="mb-6 text-sm font-semibold text-brand-700">じすいログ</p>
      <Show
        when={found()}
        fallback={
          <div class="flex flex-col gap-6">
            <div>
              <h1 class="text-xl font-bold">招待リンクから開いてください</h1>
              <p class="mt-2 text-sm text-stone-500">
                もう使っている端末の「設定」で「招待リンクとコードを作る」を押すと、リンクとコードが出ます。
              </p>
            </div>
            <form class="flex flex-col gap-3" onSubmit={submit}>
              <label class="flex flex-col gap-1">
                <span class="text-sm text-stone-600">ホーム画面に追加したアプリでは、招待のコードを入れる</span>
                <input
                  autocomplete="off"
                  autocapitalize="characters"
                  spellcheck={false}
                  maxlength={12}
                  placeholder="ABCD-EFGH"
                  class="rounded-xl border border-stone-300 bg-white px-4 py-3 text-center font-mono text-2xl tracking-[0.15em] uppercase outline-none focus:border-brand-500"
                  value={draft()}
                  onInput={(e) => setDraft(e.currentTarget.value)}
                />
              </label>
              <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
              <button
                type="submit"
                disabled={busy() || !draft().trim()}
                class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
              >
                {busy() ? '確かめています…' : '次へ'}
              </button>
            </form>
          </div>
        }
      >
        {(current) => <JoinFlow invite={{ code: current().code }} preview={current().preview} />}
      </Show>
    </main>
  )
}
