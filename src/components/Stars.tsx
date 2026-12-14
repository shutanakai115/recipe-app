import { For, Show } from 'solid-js'

export function StarsValue(props: { value: number | null; class?: string }) {
  return (
    <Show when={props.value !== null} fallback={<span class="text-stone-400">–</span>}>
      <span class={['whitespace-nowrap tabular-nums', props.class]}>
        <span class="text-amber-500">★</span>
        {props.value!.toFixed(1)}
      </span>
    </Show>
  )
}

export function StarsInput(props: {
  label: string
  value: number | undefined
  onChange: (value: number | undefined) => void
}) {
  return (
    <div class="flex items-center justify-between gap-3">
      <span class="min-w-0 truncate text-sm text-stone-600">{props.label}</span>
      <div class="flex" role="radiogroup" aria-label={`${props.label}の★`}>
        <For each={[1, 2, 3, 4, 5]}>
          {(n) => (
            <button
              type="button"
              role="radio"
              aria-checked={props.value === n ? 'true' : 'false'}
              aria-label={`★${n}`}
              class={[
                'px-1 text-3xl leading-none transition-colors',
                (props.value ?? 0) >= n ? 'text-amber-500' : 'text-stone-300',
              ]}
              onClick={() => props.onChange(props.value === n ? undefined : n)}
            >
              ★
            </button>
          )}
        </For>
      </div>
    </div>
  )
}
