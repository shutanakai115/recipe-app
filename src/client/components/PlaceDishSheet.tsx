import { For, Show, createMemo, createSignal, flush } from 'solid-js'
import { daysAgoText, formatDay, localToday } from '~/lib/dates'
import { DEFAULT_SORT, type SortKey, rankDishes } from '~/lib/dishes'
import { photoUrl } from '~/lib/photos'
import { filterDishes, foldKana, searchWords } from '~/lib/search'
import { DEFAULT_MEAL_SLOT, type MealSlot } from '~/lib/meal-slots'
import type { DishSummary } from '~/worker/queries'
import { client, errorMessage, getChoices, send } from '../api'
import { EASE_OUT, animate } from '../motion'
import { Boundary } from './Boundary'
import { DishFinder } from './DishFinder'
import { Icon } from './Icon'
import { DASHED_ACTION, ERROR, HINT, LABEL, LIST, TEXT_ACTION } from './looks'
import { DishName, dishInitial } from './LinkBadge'
import { Sheet } from './Sheet'
import { SortTabs } from './SortTabs'
import { CookCount, MealPicker } from './Tags'

const SUGGEST_SHOWN = 3

export function PlaceDishSheet(props: { date: string; onClose: () => void }) {
  return (
    <Sheet title={`${formatDay(props.date)}の献立に追加`} onClose={props.onClose}>
      <Boundary>
        <PlaceDish date={props.date} onDone={props.onClose} />
      </Boundary>
    </Sheet>
  )
}

function PlaceDish(props: { date: string; onDone: () => void }) {
  const data = createMemo(() => getChoices(props.date))
  const today = localToday()
  const [query, setQuery] = createSignal('')
  const [tagIds, setTagIds] = createSignal<string[]>([])
  const [sort, setSort] = createSignal<SortKey>(DEFAULT_SORT)
  const [meal, setMeal] = createSignal<MealSlot>(DEFAULT_MEAL_SLOT)
  const [offset, setOffset] = createSignal(0)
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  let suggestList: HTMLUListElement | undefined

  const q = () => query().trim()
  const searching = () => q() !== '' || tagIds().length > 0
  const matches = createMemo(() => rankDishes(filterDishes(data().dishes, searchWords(query()), tagIds()), sort()))
  const exact = () => data().dishes.some((d) => foldKana(d.name) === foldKana(q()))
  const shown = createMemo(() => {
    const list = data().suggestions
    if (list.length <= SUGGEST_SHOWN) return list
    return Array.from({ length: SUGGEST_SHOWN }, (_, i) => list[(offset() + i) % list.length]!)
  })

  const nextSuggestions = async () => {
    const cards = [...(suggestList?.querySelectorAll<HTMLElement>('[data-suggest]') ?? [])]
    const out = cards.map((card, i) =>
      animate(card, [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(90deg)', opacity: 0.4 }], {
        duration: 140,
        delay: i * 40,
        easing: 'ease-in',
        fill: 'forwards',
      }),
    )
    await Promise.all(out.map((a) => a?.finished.catch(() => undefined)))
    setOffset((o) => (o + SUGGEST_SHOWN) % Math.max(1, data().suggestions.length))
    flush()
    for (const a of out) a?.cancel()
    suggestList?.querySelectorAll<HTMLElement>('[data-suggest]').forEach((card, i) =>
      animate(card, [{ transform: 'rotateX(-90deg)', opacity: 0.4 }, { transform: 'rotateX(0deg)', opacity: 1 }], {
        duration: 200,
        delay: i * 40,
        easing: EASE_OUT,
      }),
    )
  }

  const place = async (dish: { dishId: string } | { name: string }) => {
    if (busy()) return
    setBusy(true)
    setError(null)
    try {
      await send(() =>
        client.api.plans.$post({ json: { plannedOn: props.date, meal: meal(), ...dish } }),
      )
      props.onDone()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  const detail = (d: DishSummary) => (d.lastCookedOn ? daysAgoText(d.lastCookedOn, today) : '未記録')

  return (
    <div class="flex flex-col gap-4">
      <MealPicker selected={meal()} onChange={setMeal} />

      <Show when={!searching() && data().suggestions.length > 0}>
        <section aria-label="おすすめ">
          <div class="mb-1 flex items-center justify-between">
            <h3 class={LABEL}>おすすめ</h3>
            <Show when={data().suggestions.length > SUGGEST_SHOWN}>
              <button
                type="button"
                class={TEXT_ACTION}
                onClick={() => void nextSuggestions()}
              >
                ほかの候補
              </button>
            </Show>
          </div>
          <p class={[HINT, 'mb-2']}>
            点数が +1 以上で苦手の付いていない、2週間以上作っていない・前後1週間に予定の無い料理
          </p>
          <ul ref={(el) => (suggestList = el)} class="flex flex-col gap-2 [perspective:700px]">
            <For keyed={(item) => item.id} each={shown()}>
              {(dish) => (
                <li data-suggest={dish().id}>
                  <button
                    type="button"
                    disabled={busy()}
                    class="flex min-h-14 w-full items-center gap-3 rounded-[14px] border-[2.5px] border-ink bg-surface px-3 py-2 text-left shadow-hard-sm active:brightness-95"
                    onClick={() => void place({ dishId: dish().id })}
                  >
                    <ChoiceThumb dish={dish()} class="size-12" />
                    <span class="min-w-0 flex-1">
                      <span class="block truncate font-display text-base">
                        <DishName name={dish().name} url={dish().referenceUrl} />
                      </span>
                      <span class="text-xs font-bold text-ink/60">{detail(dish())}</span>
                    </span>
                    <CookCount count={dish().count} />
                  </button>
                </li>
              )}
            </For>
          </ul>
        </section>
      </Show>

      <section aria-label="料理をさがす">
        <DishFinder
          tags={data().tags}
          text={query()}
          onText={setQuery}
          tagIds={tagIds()}
          onTags={setTagIds}
          placeholder="料理名・材料・作り方・コメント・新しい名前"
        />
        <Show when={q() && !exact()}>
          <button
            type="button"
            disabled={busy()}
            class={[DASHED_ACTION, 'mt-2']}
            onClick={() => void place({ name: q() })}
          >
            <Icon name="plus" class="size-4" />「{q()}」を新しい料理として追加
          </button>
        </Show>
      </section>

      <Show when={error()}>{(message) => <p class={ERROR}>{message()}</p>}</Show>

      <section aria-label="全部の料理">
        <h3 class={[LABEL, 'mb-1']}>{searching() ? 'さがした料理' : '全部の料理'}</h3>
        <div class="mb-2">
          <SortTabs value={sort()} onChange={setSort} />
        </div>
        <Show when={matches().length > 0} fallback={<p class={[HINT, 'py-2']}>見つかりませんでした</p>}>
          <ul class={LIST} data-choices>
            <For keyed={(item) => item.id} each={matches()}>
              {(dish) => (
                <li>
                  <button
                    type="button"
                    disabled={busy()}
                    class="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left active:bg-wall"
                    onClick={() => void place({ dishId: dish().id })}
                    data-choice={dish().name}
                  >
                    <ChoiceThumb dish={dish()} class="size-10" />
                    <span class="min-w-0 flex-1">
                      <span class="block truncate font-black">
                        <DishName name={dish().name} url={dish().referenceUrl} />
                      </span>
                      <span class="text-xs font-bold text-ink/60">{detail(dish())}</span>
                    </span>
                    <CookCount count={dish().count} />
                  </button>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </section>
    </div>
  )
}

function ChoiceThumb(props: { dish: DishSummary; class: string }) {
  return (
    <Show
      when={props.dish.photoKey}
      fallback={
        <span
          aria-hidden="true"
          class={[
            'flex shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-ink/55 bg-wall font-display text-ink/55',
            props.class,
          ]}
        >
          {dishInitial(props.dish.name, props.dish.referenceUrl)}
        </span>
      }
    >
      {(key) => (
        <img
          src={photoUrl(key(), 'thumb')}
          alt=""
          loading="lazy"
          data-choice-photo
          class={['shrink-0 rounded-lg border-2 border-ink bg-wall object-cover', props.class]}
        />
      )}
    </Show>
  )
}
