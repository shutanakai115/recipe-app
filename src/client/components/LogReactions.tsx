import { For, Show } from 'solid-js'
import type { Tag } from '~/lib/tags'
import type { LogEntry, Member } from '~/worker/queries'
import { TagChip } from './Tags'

const nameIn = (members: Member[], id: string) => members.find((m) => m.id === id)?.name ?? '?'

// 記録への反応とコメント。一人ずつ、誰が付けたかを出す(外したメンバーも名前で残す)。
// 前の版のコメント(誰が書いたか分からない)は名前なしで最後に出す
export function LogReactions(props: { log: LogEntry; members: Member[]; tags: Tag[] }) {
  const people = () => {
    const ids = [...props.log.reactions.map((r) => r.memberId), ...props.log.comments.map((c) => c.memberId)]
    return props.members.filter((m) => ids.includes(m.id))
  }
  const tagOf = (id: string) => props.tags.find((t) => t.id === id)
  return (
    <Show when={people().length > 0 || props.log.comment}>
      <ul class="mt-1 flex flex-col gap-1" data-reactions>
        <For keyed={(m) => m.id} each={people()}>
          {(member) => (
            <li class="flex flex-wrap items-center gap-1 text-sm" data-reaction-member={member().id}>
              <span class="mr-0.5 text-xs font-semibold text-stone-600">{member().name}</span>
              <For keyed={(r) => r.tagId} each={props.log.reactions.filter((r) => r.memberId === member().id)}>
                {(r) => <Show when={tagOf(r().tagId)}>{(tag) => <TagChip tag={tag()} />}</Show>}
              </For>
              <Show when={props.log.comments.find((c) => c.memberId === member().id)}>
                {(c) => <span class="min-w-0 break-words text-stone-600">「{c().comment}」</span>}
              </Show>
            </li>
          )}
        </For>
        <Show when={props.log.comment}>
          <li class="text-sm text-stone-500">{props.log.comment}</li>
        </Show>
      </ul>
    </Show>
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
