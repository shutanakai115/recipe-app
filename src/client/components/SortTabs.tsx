import { For } from 'solid-js'
import type { SortKey } from '~/lib/dishes'

const sortTabs: { key: SortKey; label: string }[] = [
  { key: 'liked', label: '好評' },
  { key: 'stale', label: 'ご無沙汰' },
  { key: 'count', label: 'よく作る' },
]

export function SortTabs(props: { value: SortKey; onChange: (key: SortKey) => void }) {
  return (
    <div class="grid grid-cols-3 overflow-hidden rounded-full border-2 border-ink bg-surface text-sm" role="group" aria-label="並び">
      <For each={sortTabs}>
        {(tab) => (
          <button
            type="button"
            aria-pressed={props.value === tab.key ? 'true' : 'false'}
            class={[
              'min-h-11 font-black not-first:border-l-2 not-first:border-ink',
              props.value === tab.key ? 'bg-ink text-surface' : 'text-ink/70',
            ]}
            onClick={() => props.onChange(tab.key)}
          >
            {tab.label}
          </button>
        )}
      </For>
    </div>
  )
}
