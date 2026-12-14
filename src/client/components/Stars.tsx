import { For, Show } from 'solid-js'
import { EASE_OUT, animate } from '../motion'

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

// タップした★まで、左から順に塗られて弾む。1つ 0.24 秒で、隣とは 0.025 秒ずらす
function popStars(group: HTMLElement, upTo: number) {
  group.querySelectorAll<HTMLElement>('[data-star]').forEach((star, i) => {
    if (i >= upTo) return
    animate(
      star,
      [
        { transform: 'scale(.3)', opacity: 0.4 },
        { transform: 'scale(1.25)', opacity: 1, offset: 0.45 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 240, delay: i * 25, easing: EASE_OUT },
    )
  })
}

// ★1つの押せる大きさは 44×44px
export function StarsInput(props: {
  label: string
  value: number | undefined
  onChange: (value: number | undefined) => void
}) {
  let group: HTMLDivElement | undefined
  const tap = (n: number) => {
    const next = props.value === n ? undefined : n
    props.onChange(next)
    if (next !== undefined && group) popStars(group, next)
  }
  return (
    <div class="flex items-center justify-between gap-2">
      <span class="min-w-0 truncate text-sm text-stone-600">{props.label}</span>
      <div
        ref={(el) => (group = el)}
        class="flex shrink-0"
        role="radiogroup"
        aria-label={`${props.label}の★`}
      >
        <For each={[1, 2, 3, 4, 5]}>
          {(n) => (
            <button
              type="button"
              role="radio"
              aria-checked={props.value === n ? 'true' : 'false'}
              aria-label={`★${n}`}
              class={[
                'flex size-11 items-center justify-center text-3xl leading-none',
                (props.value ?? 0) >= n ? 'text-amber-500' : 'text-stone-300',
              ]}
              onClick={() => tap(n)}
            >
              <span data-star class="inline-block">
                ★
              </span>
            </button>
          )}
        </For>
      </div>
    </div>
  )
}
