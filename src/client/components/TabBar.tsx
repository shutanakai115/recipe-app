import { useLocation } from '@solidjs/router'
import { For } from 'solid-js'

// paths はそのタブを今いるタブとして光らせる URL の頭。献立のタブはカレンダー(/days)でも光らせる
const tabs = [
  { to: '/', label: '今日', icon: '☀', paths: ['/'] },
  { to: '/dishes', label: '一覧', icon: '☰', paths: ['/dishes', '/settings'] },
  { to: '/plan', label: '献立', icon: '▦', paths: ['/plan', '/days'] },
  { to: '/shopping', label: '買い物', icon: '✓', paths: ['/shopping'] },
] as const

const matches = (pathname: string, path: string) =>
  path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`)

export function TabBar() {
  const location = useLocation()
  const active = (paths: readonly string[]) => paths.some((p) => matches(location.pathname, p))
  return (
    <nav class="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur [view-transition-name:tab-bar]">
      <ul class="mx-auto grid max-w-xl grid-cols-4">
        <For each={tabs}>
          {(tab) => (
            <li>
              <a
                href={tab.to}
                class={[
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-xs',
                  active(tab.paths) ? 'font-semibold text-brand-600' : 'text-stone-500',
                ]}
              >
                <span class="text-xl leading-none" aria-hidden="true">
                  {tab.icon}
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
