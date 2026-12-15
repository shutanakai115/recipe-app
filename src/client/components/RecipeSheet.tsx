import { For, Show, createMemo, createSignal } from 'solid-js'
import { agoLabel, todayInJapan } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { amountLabel } from '~/lib/ingredients'
import { IMPRESSIONS_SHOWN, impressionLogs, scaleIngredients, visibleImpressions } from '~/lib/recipe'
import { photoUrl } from '~/lib/photos'
import { getDish, getTags } from '../api'
import { Boundary } from './Boundary'
import { Icon } from './Icon'
import { ReferenceLink } from './LinkBadge'
import { LogReactions } from './LogReactions'
import { Sheet } from './Sheet'

// 献立カードから開くレシピ。写真・前回までの感想(新しい2回分、残りは「もっと見る」)・予定の人数に合わせた材料・作り方・元のレシピ。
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
  const scaled = () => scaleIngredients(dish().ingredients, props.servings, dish().servings)

  const impressions = () => impressionLogs(data().logs)
  const [expanded, setExpanded] = createSignal(false)
  let toggleButton: HTMLButtonElement | undefined
  // 開け閉めしても「もっと見る・表示を少なくする」のボタンが画面の同じ高さに残るよう、シートの中を動いた分だけずらす
  const toggle = () => {
    const before = toggleButton?.getBoundingClientRect().top ?? 0
    setExpanded((open) => !open)
    requestAnimationFrame(() => {
      const scroller = toggleButton?.closest<HTMLElement>('[role="dialog"]')
      if (toggleButton && scroller) scroller.scrollTop += toggleButton.getBoundingClientRect().top - before
    })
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

      <Show when={impressions().length > 0}>
        <section data-impressions>
          <h3 class="mb-1.5 text-sm font-semibold text-stone-600">前回までの感想</h3>
          <ul class="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
            <For keyed={(l) => l.id} each={visibleImpressions(impressions(), expanded())}>
              {(log) => (
                <li class="px-3 py-2" data-impression={log().cookedOn}>
                  <p class="text-xs font-semibold text-stone-500">{agoLabel(log().cookedOn, todayInJapan())}</p>
                  <LogReactions log={log()} members={data().members} tags={tags().tags} />
                </li>
              )}
            </For>
          </ul>
          <Show when={impressions().length > IMPRESSIONS_SHOWN}>
            <button
              ref={(el) => (toggleButton = el)}
              type="button"
              class="mt-1 min-h-11 rounded-lg px-1 text-sm font-semibold text-brand-600"
              onClick={toggle}
              data-impressions-toggle
            >
              {expanded() ? '表示を少なくする' : `もっと見る(あと${impressions().length - IMPRESSIONS_SHOWN}回)`}
            </button>
          </Show>
        </section>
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
