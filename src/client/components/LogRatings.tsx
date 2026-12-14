import { For, Show } from 'solid-js'
import type { LogEntry, Member } from '~/worker/queries'

const nameIn = (members: Member[], id: string) => members.find((m) => m.id === id)?.name ?? '?'

export function LogRatings(props: { ratings: LogEntry['ratings']; members: Member[] }) {
  return (
    <span class="flex flex-wrap gap-x-3 text-sm text-stone-600">
      <For keyed={(r) => r.memberId} each={props.ratings}>
        {(r) => (
          <span class="whitespace-nowrap">
            {nameIn(props.members, r().memberId)}
            <span class="ml-0.5 text-amber-500">{'★'.repeat(r().rating)}</span>
            <span class="text-stone-300">{'★'.repeat(5 - r().rating)}</span>
          </span>
        )}
      </For>
    </span>
  )
}

// 作った人。外したメンバーも名前で残す
export function LogCooks(props: { cooks: string[]; members: Member[] }) {
  return (
    <Show when={props.cooks.length > 0}>
      <p class="text-xs text-stone-500" data-cooks>
        作った人 {props.cooks.map((id) => nameIn(props.members, id)).join('・')}
      </p>
    </Show>
  )
}
