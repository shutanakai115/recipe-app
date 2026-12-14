import { useLocation } from '@solidjs/router'
import { Errored, For, Loading, Show, createMemo } from 'solid-js'
import { applyMarks } from '~/lib/shopping'
import { getShopping } from '../api'
import { pendingMarks } from '../sync'

// paths はそのタブを今いるタブとして光らせる URL の頭
const tabs = [
  { to: '/', label: '今日', icon: '☀', paths: ['/', '/settings'] },
  { to: '/dishes', label: '献立を考える', icon: '☰', paths: ['/dishes'] },
  { to: '/shopping', label: '買い物', icon: '✓', paths: ['/shopping'] },
] as const

const matches = (pathname: string, path: string) =>
  path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`)

// 買い物のタブに、まだ買っていない物の数を出す(端末に貯めた印も重ねる)
function ShoppingCount(props: { items: () => Awaited<ReturnType<typeof getShopping>>['items'] }) {
  const left = () => applyMarks(props.items(), pendingMarks()).filter((i) => i.checkedAt === null).length
  return (
    <Show when={left() > 0}>
      <span
        class="absolute -right-2.5 -top-1 min-w-5 rounded-full bg-brand-600 px-1 text-center text-[11px] font-bold leading-5 text-white"
        data-shopping-count
      >
        {left()}
      </span>
    </Show>
  )
}

export function TabBar() {
  const location = useLocation()
  const active = (paths: readonly string[]) => paths.some((p) => matches(location.pathname, p))
  // 読み込みはタブの外で始め、数字を出す所だけが待つ
  const shopping = createMemo(() => getShopping())
  return (
    <nav class="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur [view-transition-name:tab-bar]">
      <ul class="mx-auto grid max-w-xl grid-cols-3">
        <For each={tabs}>
          {(tab) => (
            <li>
              <a
                href={tab.to}
                aria-current={active(tab.paths) ? 'page' : undefined}
                class={[
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-xs',
                  active(tab.paths) ? 'font-semibold text-brand-600' : 'text-stone-500',
                ]}
              >
                <span class="relative text-xl leading-none" aria-hidden="true">
                  {tab.icon}
                  <Show when={tab.to === '/shopping'}>
                    <Errored fallback={null}>
                      <Loading fallback={null}>
                        <ShoppingCount items={() => shopping().items} />
                      </Loading>
                    </Errored>
                  </Show>
                </span>
                {tab.label}
              </a>
            </li>
          )}
        </For>
      </ul>
    </nav>
  )
}
