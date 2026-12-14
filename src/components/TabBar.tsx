import { Link } from '@tanstack/solid-router'
import { For } from 'solid-js'

const tabs = [
  { to: '/record', label: '記録', icon: '✎' },
  { to: '/dishes', label: '一覧', icon: '☰' },
  { to: '/days', label: '日別', icon: '▦' },
  { to: '/settings', label: '設定', icon: '⚙' },
] as const

export function TabBar() {
  return (
    <nav class="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul class="mx-auto grid max-w-xl grid-cols-4">
        <For each={tabs}>
          {(tab) => (
            <li>
              <Link
                to={tab.to}
                class="flex flex-col items-center gap-0.5 py-2 text-xs"
                activeProps={{ class: 'text-brand-600 font-semibold' }}
                inactiveProps={{ class: 'text-stone-500' }}
              >
                <span class="text-xl leading-none" aria-hidden="true">
                  {tab.icon}
                </span>
                {tab.label}
              </Link>
            </li>
          )}
        </For>
      </ul>
    </nav>
  )
}
