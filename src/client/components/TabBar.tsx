import { For } from 'solid-js'

const tabs = [
  { to: '/record', label: '記録', icon: '✎' },
  { to: '/dishes', label: '一覧', icon: '☰' },
  { to: '/days', label: '日別', icon: '▦' },
  { to: '/settings', label: '設定', icon: '⚙' },
] as const

// 今いるタブは router が付ける data-active で色を変える
export function TabBar() {
  return (
    <nav class="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul class="mx-auto grid max-w-xl grid-cols-4">
        <For each={tabs}>
          {(tab) => (
            <li>
              <a
                href={tab.to}
                class="flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-xs text-stone-500 data-active:font-semibold data-active:text-brand-600"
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
