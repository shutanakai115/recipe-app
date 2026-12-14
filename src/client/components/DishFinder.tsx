import { For, Show } from 'solid-js'
import { frequentTags, tagCandidates } from '~/lib/search'
import type { TagEntry } from '~/worker/queries'
import { Icon } from './Icon'
import { TagButton } from './Tags'

// 料理をさがす欄。言葉(料理名・材料・メモ・コメント)とタグの絞り込み。
// 打つと合うタグの候補が出て、押すと絞り込みの印(チップ)になる。欄の下には、よく使うタグを横に並べる。
// 反応と品目のタグだけを使う(時間のタグは予定に付くので料理は絞れない)
export function DishFinder(props: {
  tags: TagEntry[]
  text: string
  onText: (text: string) => void
  tagIds: string[]
  onTags: (ids: string[]) => void
  placeholder: string
}) {
  const usable = () => props.tags.filter((t) => t.kind !== 'meal')
  const selected = () => props.tagIds.map((id) => usable().find((t) => t.id === id)).filter((t) => t !== undefined)
  const candidates = () => tagCandidates(usable(), props.text, props.tagIds)
  const frequent = () => frequentTags(usable(), props.tagIds)

  const pick = (id: string) => {
    props.onTags([...props.tagIds, id])
    props.onText('')
  }

  return (
    <div class="flex flex-col gap-2" data-dish-finder>
      <div class="relative">
        <Icon name="search" class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
        <input
          type="search"
          aria-label="料理をさがす"
          placeholder={props.placeholder}
          autocomplete="off"
          class="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-base outline-none focus:border-brand-500"
          value={props.text}
          onInput={(e) => props.onText(e.currentTarget.value)}
        />
      </div>
      <Show when={candidates().length > 0}>
        <div class="flex flex-wrap gap-2" role="group" aria-label="タグの候補" data-tag-candidates>
          <For keyed={(t) => t.id} each={candidates()}>
            {(tag) => (
              <TagButton tag={tag()} selected={false} label={`${tag().name}で絞り込む`} onClick={() => pick(tag().id)} />
            )}
          </For>
        </div>
      </Show>
      <Show when={selected().length > 0}>
        <div class="flex flex-wrap gap-2" role="group" aria-label="絞り込み中のタグ" data-selected-tags>
          <For keyed={(t) => t.id} each={selected()}>
            {(tag) => (
              <TagButton
                tag={tag()}
                selected
                label={`${tag().name}の絞り込みを外す`}
                onClick={() => props.onTags(props.tagIds.filter((id) => id !== tag().id))}
              />
            )}
          </For>
        </div>
      </Show>
      <Show when={frequent().length > 0}>
        <div class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="よく使うタグ" data-frequent-tags>
          <For keyed={(t) => t.id} each={frequent()}>
            {(tag) => <TagButton tag={tag()} selected={false} label={`${tag().name}で絞り込む`} onClick={() => pick(tag().id)} />}
          </For>
        </div>
      </Show>
    </div>
  )
}
