import { For } from 'solid-js'
import type { LogEntry, Member } from '~/server/queries'

export function LogRatings(props: { ratings: LogEntry['ratings']; members: Member[] }) {
  const nameOf = (id: string) => props.members.find((m) => m.id === id)?.name ?? '?'
  return (
    <span class="flex flex-wrap gap-x-3 text-sm text-stone-600">
      <For each={props.ratings}>
        {(r) => (
          <span class="whitespace-nowrap">
            {nameOf(r.memberId)}
            <span class="ml-0.5 text-amber-500">{'★'.repeat(r.rating)}</span>
            <span class="text-stone-300">{'★'.repeat(5 - r.rating)}</span>
          </span>
        )}
      </For>
    </span>
  )
}
