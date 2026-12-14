import { For } from 'solid-js'
import type { SortKey } from '~/lib/dishes'

const sortTabs: { key: SortKey; label: string }[] = [
  { key: 'liked', label: 'また食べたい' },
  { key: 'stale', label: 'ご無沙汰' },
  { key: 'count', label: 'よく作る' },
]

// 料理の並び(また食べたい・お気に入りが多い順・ご無沙汰・よく作る)。料理の一覧と献立に追加するシートで同じものを使う
export function SortTabs(props: { value: SortKey; onChange: (key: SortKey) => void }) {
  return (
    <div class="grid grid-cols-3 rounded-xl bg-stone-200 p-1 text-sm" role="group" aria-label="並び">
      <For each={sortTabs}>
        {(tab) => (
          <button
            type="button"
            aria-pressed={props.value === tab.key ? 'true' : 'false'}
            class={['min-h-11 rounded-lg', props.value === tab.key ? 'bg-white font-semibold shadow-sm' : 'text-stone-600']}
            onClick={() => props.onChange(tab.key)}
          >
            {tab.label}
          </button>
        )}
      </For>
    </div>
  )
}
