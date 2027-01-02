import { For, Show } from 'solid-js'
import { frequentTags, tagCandidates } from '~/lib/search'
import { groupByKind } from '~/lib/tags'
import type { TagEntry } from '~/worker/queries'
import { TagButton } from './Tags'
import { TextInput } from './TextInput'

type TagSearch = {
  tags: TagEntry[]
  text: string
  onText: (text: string) => void
  tagIds: string[]
  onTags: (ids: string[]) => void
}

export function DishFinder(props: TagSearch & { placeholder: string }) {
  return (
    <div class="flex flex-col gap-2" data-dish-finder>
      <TextInput
        icon="search"
        type="search"
        aria-label="料理をさがす"
        placeholder={props.placeholder}
        autocomplete="off"
        value={props.text}
        onValueChange={(value) => props.onText(value)}
      />
      <TagFilters {...props} />
    </div>
  )
}

export function TagFilters(props: TagSearch) {
  const selected = () => props.tagIds.map((id) => props.tags.find((t) => t.id === id)).filter((t) => t !== undefined)
  const candidates = () => tagCandidates(props.tags, props.text, props.tagIds)
  const frequent = () => groupByKind(frequentTags(props.tags, props.tagIds))

  const pick = (id: string) => {
    props.onTags([...props.tagIds, id])
    props.onText('')
  }

  return (
    <>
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
    </>
  )
}
