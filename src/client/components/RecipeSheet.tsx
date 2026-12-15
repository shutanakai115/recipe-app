import { For, Show, createMemo } from 'solid-js'
import { agoLabel, todayInJapan } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { amountLabel, roundAmount, scaleAmount } from '~/lib/ingredients'
import { photoUrl } from '~/lib/photos'
import { getDish, getTags } from '../api'
import { Boundary } from './Boundary'
import { Icon } from './Icon'
import { ReferenceLink } from './LinkBadge'
import { Sheet } from './Sheet'

// 献立カードから開くレシピ。写真・予定の人数に合わせた材料・作り方・元のレシピ・前回のふたりの感想を1行。
// 編集とこれまでの記録は料理のページに置き、一番下から開く
export function RecipeSheet(props: { dishId: string; dishName: string; servings: number; onClose: () => void }) {
  return (
    <Sheet title={dishLabel(props.dishName)} onClose={props.onClose}>
      <Boundary>
        <Recipe dishId={props.dishId} servings={props.servings} />
      </Boundary>
    </Sheet>
  )
}

function Recipe(props: { dishId: string; servings: number }) {
  const data = createMemo(() => getDish(props.dishId))
  const tags = createMemo(() => getTags())
  const dish = () => data().dish
  const scaled = () =>
    dish().ingredients.map((item) => {
      const amount = scaleAmount(item.amount, props.servings, dish().servings)
      return {
        ...item,
        amount: amount === null || props.servings === dish().servings ? amount : roundAmount(amount, item.unit),
      }
    })

  // 前回の記録の、一人ずつの反応とコメントを1行に
  const lastImpression = () => {
    const log = data().logs.find((l) => l.reactions.length > 0 || l.comments.length > 0 || l.comment)
    if (!log) return null
    const tagName = (id: string) => tags().tags.find((t) => t.id === id)?.name
    const people = data()
      .members.map((m) => {
        const names = log.reactions.filter((r) => r.memberId === m.id).map((r) => tagName(r.tagId))
        const comment = log.comments.find((c) => c.memberId === m.id)?.comment
        const parts = [...names.filter(Boolean), comment ? `「${comment}」` : null].filter(Boolean)
        return parts.length > 0 ? `${m.name} ${parts.join(' ')}` : null
      })
      .filter(Boolean)
    const text = [...people, log.comment].filter(Boolean).join(' / ')
    return { when: agoLabel(log.cookedOn, todayInJapan()), text }
  }

  return (
    <div class="flex flex-col gap-4" data-recipe={props.dishId}>
      <Show when={dish().photoKey}>
        {(key) => (
          <img
            src={photoUrl(key(), 'thumb')}
            alt=""
            class="aspect-[4/3] max-h-56 w-full rounded-xl bg-stone-200 object-cover"
          />
        )}
      </Show>

      <Show when={lastImpression()}>
        {(last) => (
          <p class="truncate rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-600" data-last-impression>
            <span class="mr-1 text-xs font-semibold text-stone-500">前回({last().when})</span>
            {last().text}
          </p>
        )}
      </Show>

      <section>
        <h3 class="mb-1.5 text-sm font-semibold text-stone-600">
          材料<span class="ml-2 text-xs font-normal text-stone-500">この予定の{props.servings}人分</span>
        </h3>
        <Show
          when={scaled().length > 0}
          fallback={<p class="text-sm text-stone-400">材料はまだありません</p>}
        >
          <ul class="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white" data-ingredients>
            <For each={scaled()}>
              {(item) => (
                <li class="flex items-baseline justify-between gap-3 px-3 py-2 text-sm">
                  <span class="min-w-0 break-words">
                    {item.name}
                    <Show when={item.note}>
                      <span class="ml-1 text-xs text-stone-500">({item.note})</span>
                    </Show>
                  </span>
                  <span class="shrink-0 tabular-nums text-stone-600">{amountLabel(item.amount, item.unit)}</span>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </section>

      <Show when={dish().memo}>
        <section>
          <h3 class="mb-1.5 text-sm font-semibold text-stone-600">作り方</h3>
          <p class="whitespace-pre-wrap text-sm">{dish().memo}</p>
        </section>
      </Show>

      <Show when={dish().referenceUrl}>{(url) => <ReferenceLink url={url()} />}</Show>

      <a
        href={`/dishes/${encodeURIComponent(props.dishId)}`}
        class="flex min-h-12 items-center justify-between rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-700 active:bg-stone-50"
      >
        料理のページへ(編集・これまでの記録)
        <Icon name="chevronRight" class="size-4 text-stone-400" />
      </a>
    </div>
  )
}
