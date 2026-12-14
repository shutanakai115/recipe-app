import { useSearchParams } from '@solidjs/router'
import { Show, createMemo, createSignal } from 'solid-js'
import { getInvite } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { InstallGuide } from '../components/InstallGuide'
import { JoinFlow } from '../components/JoinFlow'
import { currentInstallGuide } from '../pwa'

// /join?t=…。ホーム画面のアプリの中ならそのまま招待を使う。
// ブラウザなら招待はまだ使わず、ホーム画面への追加とコードの入力を案内する
export function JoinPage() {
  const [params] = useSearchParams()
  const token = createMemo(() => (typeof params.t === 'string' ? params.t : ''))
  const guide = currentInstallGuide()
  const [useHere, setUseHere] = createSignal(guide === 'standalone')
  const preview = createMemo(() => getInvite(token()))

  return (
    <main class="mx-auto flex min-h-dvh max-w-sm flex-col px-6 py-10">
      <Title text="招待" />
      <p class="mb-6 text-sm font-semibold text-brand-700">じすいログ</p>
      <Boundary>
        <Show
          when={useHere()}
          fallback={
            <InstallGuide kind={guide} code={preview().code} onUseInBrowser={() => setUseHere(true)} />
          }
        >
          <JoinFlow invite={{ token: token() }} preview={preview()} />
        </Show>
      </Boundary>
    </main>
  )
}
