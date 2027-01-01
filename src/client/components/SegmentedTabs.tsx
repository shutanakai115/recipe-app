import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/solid/segmented-control'
import { For } from 'solid-js'

export function SegmentedTabs<T extends string>(props: {
  label: string
  value: T
  options: readonly { value: T; label: string; disabled?: boolean }[]
  onChange: (value: T) => void
}) {
  return (
    <SegmentedControl
      aria-label={props.label}
      value={props.value}
      onValueChange={(next) => next !== null && props.onChange(next)}
      class="flex shrink-0"
    >
      <For each={props.options}>
        {(option) => (
          <SegmentedControlItem value={option.value} disabled={option.disabled} class="group flex min-h-11 min-w-11 items-center outline-none disabled:opacity-40">
            <span class="flex-1 border-y-2 border-ink px-3.5 text-center text-xs leading-5 font-black group-first-of-type:rounded-l-full group-first-of-type:border-l-2 group-last-of-type:rounded-r-full group-last-of-type:border-r-2 group-focus-visible:outline-2 group-focus-visible:outline-accent group-data-checked:bg-ink group-data-checked:text-surface">
              {option.label}
            </span>
          </SegmentedControlItem>
        )}
      </For>
    </SegmentedControl>
  )
}
