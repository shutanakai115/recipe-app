import { For, Show, createMemo, createSignal } from 'solid-js'
import { agoLabel } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { type Ingredient, amountLabel } from '~/lib/ingredients'
import { IMPRESSIONS_SHOWN, impressionLogs, scaleIngredients, visibleImpressions } from '~/lib/recipe'
import { photoUrl } from '~/lib/photos'
import { houseToday } from '../house-today'
import { getDish, getMe, getTags } from '../api'
import { Boundary } from './Boundary'
import { Icon } from './Icon'
import { ReferenceLink } from './LinkBadge'
import { LogReactions } from './LogReactions'
import { HINT, LABEL, LIST, SUBLABEL, TEXT_ACTION } from './looks'
import { Sheet } from './Sheet'

export function RecipeSheet(props: { dishId: string; dishName: string; servings: number; onClose: () => void }) {
  return (
    <Sheet title={dishLabel(props.dishName)} onClose={props.onClose}>
      <Boundary>
        <Recipe dishId={props.dishId} servings={props.servings} />
      </Boundary>
    </Sheet>
  )
}

export function IngredientList(props: { items: Ingredient[] }) {
  return (
    <Show when={props.items.length > 0} fallback={<p class={HINT}>材料はまだありません</p>}>
      <ul class={LIST} data-ingredients>
        <For each={props.items}>
          {(item) => (
            <li class="flex items-baseline justify-between gap-3 px-3 py-2 text-sm">
              <span class="min-w-0 font-bold break-words">
                {item.name}
                <Show when={item.note}>
                  <span class="ml-1 text-xs font-medium text-ink/60">({item.note})</span>
                </Show>
              </span>
              <span class="shrink-0 font-black tabular-nums text-ink/80">{amountLabel(item.amount, item.unit)}</span>
            </li>
          )}
        </For>
      </ul>
    </Show>
  )
}

function Recipe(props: { dishId: string; servings: number }) {
  const data = createMemo(() => getDish(props.dishId))
  const tags = createMemo(() => getTags())
  const me = createMemo(() => getMe())
  const dish = () => data().dish
  const scaled = () => scaleIngredients(dish().ingredients, props.servings, dish().servings)

  const impressions = () => impressionLogs(data().logs)
  const [expanded, setExpanded] = createSignal(false)
  let toggleButton: HTMLButtonElement | undefined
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
            class="aspect-[4/3] max-h-56 w-full rounded-[14px] border-[2.5px] border-ink bg-wall object-cover"
          />
        )}
      </Show>

      <Show when={impressions().length > 0}>
        <section data-impressions>
          <h3 class={[LABEL, 'mb-1.5']}>前回までの感想</h3>
          <ul class={LIST}>
            <For keyed={(l) => l.id} each={visibleImpressions(impressions(), expanded())}>
              {(log) => (
                <li class="px-3 py-2" data-impression={log().cookedOn}>
                  <p class="text-xs font-black text-ink/60">{agoLabel(log().cookedOn, houseToday())}</p>
                  <LogReactions log={log()} members={me().members} tags={tags().tags} />
                </li>
              )}
            </For>
          </ul>
          <Show when={impressions().length > IMPRESSIONS_SHOWN}>
            <button
              ref={(el) => (toggleButton = el)}
              type="button"
              class={[TEXT_ACTION, 'mt-1']}
              onClick={toggle}
              data-impressions-toggle
            >
              {expanded() ? '表示を少なくする' : `もっと見る(あと${impressions().length - IMPRESSIONS_SHOWN}回)`}
            </button>
          </Show>
        </section>
      </Show>

      <section>
        <h3 class={[LABEL, 'mb-1.5']}>
          材料<span class={SUBLABEL}>この予定の{props.servings}人分</span>
        </h3>
        <IngredientList items={scaled()} />
      </section>

      <Show when={dish().memo}>
        <section>
          <h3 class={[LABEL, 'mb-1.5']}>作り方</h3>
          <p class="whitespace-pre-wrap text-sm">{dish().memo}</p>
        </section>
      </Show>

      <Show when={dish().referenceUrl}>{(url) => <ReferenceLink url={url()} />}</Show>

      <a
        href={`/dishes/${encodeURIComponent(props.dishId)}`}
        class="flex min-h-12 items-center justify-between rounded-full border-[2.5px] border-ink bg-surface px-4 text-sm font-black text-ink active:brightness-95"
      >
        料理のページへ(編集・これまでの記録)
        <Icon name="chevronRight" class="size-4" />
      </a>
    </div>
  )
}
