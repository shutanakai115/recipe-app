import { For, Show, createMemo, createSignal, flush } from 'solid-js'
import { daysAgoText, formatDay, localToday } from '~/lib/dates'
import { type SortKey, rankDishes } from '~/lib/dishes'
import { photoUrl } from '~/lib/photos'
import { filterDishes, foldKana, searchWords } from '~/lib/search'
import { DEFAULT_MEAL_NAME } from '~/lib/tags'
import type { DishSummary } from '~/worker/queries'
import { client, errorMessage, getChoices, send } from '../api'
import { EASE_OUT, animate } from '../motion'
import { Boundary } from './Boundary'
import { DishFinder } from './DishFinder'
import { Icon } from './Icon'
import { DishName, dishInitial } from './LinkBadge'
import { Sheet } from './Sheet'
import { SortTabs } from './SortTabs'
import { LikedCount, TagPicker } from './Tags'

const SUGGEST_SHOWN = 3

// その日の献立に料理を追加するシート。どの日の「献立に追加」からも、空の日を押しても同じこれを開く。
// 上から時間(初めは夕食)、「おすすめ」、検索(言葉とタグ)、全部の料理(並びを選べる)。
// 検索した名前が無ければ、新しい料理として追加できる。1回押せば追加する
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
  const [sort, setSort] = createSignal<SortKey>('liked')
  const [meal, setMeal] = createSignal<string[]>(() => {
    const dinner = data().tags.find((t) => t.kind === 'meal' && t.name === DEFAULT_MEAL_NAME)
    return dinner ? [dinner.id] : []
  })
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

  // ほかの候補: カードを裏返すように1枚ずつめくって、次の数品に替える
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

  // 今ある料理は id で、新しい名前は名前で追加する
  const place = async (dish: { dishId: string } | { name: string }) => {
    if (busy()) return
    setBusy(true)
    setError(null)
    try {
      await send(() =>
        client.api.plans.$post({ json: { plannedOn: props.date, mealTagId: meal()[0] ?? null, ...dish } }),
      )
      props.onDone()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  const detail = (d: DishSummary) =>
    d.count === 0 ? '未記録' : `${d.count}回${d.lastCookedOn ? `・${daysAgoText(d.lastCookedOn, today)}` : ''}`

  return (
    <div class="flex flex-col gap-4">
      <TagPicker kind="meal" multiple={false} selected={meal()} onChange={setMeal} label="時間" />

      <Show when={!searching() && data().suggestions.length > 0}>
        <section aria-label="おすすめ">
          <div class="mb-1 flex items-center justify-between">
            <h3 class="text-sm font-semibold text-stone-600">おすすめ</h3>
            <Show when={data().suggestions.length > SUGGEST_SHOWN}>
              <button
                type="button"
                class="min-h-11 rounded-lg px-3 text-sm font-semibold text-brand-600 active:bg-brand-50"
                onClick={() => void nextSuggestions()}
              >
                ほかの候補
              </button>
            </Show>
          </div>
          <p class="mb-2 text-xs text-stone-500">
            また食べたいかお気に入りが付いていて苦手の無い、2週間以上作っていない・前後1週間に予定の無い料理
          </p>
          <ul ref={(el) => (suggestList = el)} class="flex flex-col gap-2 [perspective:700px]">
            <For keyed={(item) => item.id} each={shown()}>
              {(dish) => (
                <li data-suggest={dish().id}>
                  <button
                    type="button"
                    disabled={busy()}
                    class="flex min-h-14 w-full items-center gap-3 rounded-xl border border-brand-100 bg-white px-3 py-2 text-left active:bg-brand-50"
                    onClick={() => void place({ dishId: dish().id })}
                  >
                    <ChoiceThumb dish={dish()} class="size-12" />
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-lg font-semibold">
                        <DishName name={dish().name} url={dish().referenceUrl} />
                      </span>
                      <span class="text-xs text-stone-500">{detail(dish())}</span>
                    </span>
                    <LikedCount liked={dish().liked} class="font-semibold" />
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
            class="mt-2 flex min-h-12 w-full items-center gap-1 rounded-xl border border-dashed border-brand-500 bg-brand-50 px-3 text-left font-semibold text-brand-700"
            onClick={() => void place({ name: q() })}
          >
            <Icon name="plus" class="size-4" />「{q()}」を新しい料理として追加
          </button>
        </Show>
      </section>

      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>

      <section aria-label="全部の料理">
        <h3 class="mb-1 text-sm font-semibold text-stone-600">{searching() ? 'さがした料理' : '全部の料理'}</h3>
        <div class="mb-2">
          <SortTabs value={sort()} onChange={setSort} />
        </div>
        <Show when={matches().length > 0} fallback={<p class="py-2 text-sm text-stone-400">見つかりませんでした</p>}>
          <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white" data-choices>
            <For keyed={(item) => item.id} each={matches()}>
              {(dish) => (
                <li>
                  <button
                    type="button"
                    disabled={busy()}
                    class="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left active:bg-stone-50"
                    onClick={() => void place({ dishId: dish().id })}
                    data-choice={dish().name}
                  >
                    <ChoiceThumb dish={dish()} class="size-10" />
                    <span class="min-w-0 flex-1">
                      <span class="block truncate font-medium">
                        <DishName name={dish().name} url={dish().referenceUrl} />
                      </span>
                      <span class="text-xs text-stone-500">{detail(dish())}</span>
                    </span>
                    <LikedCount liked={dish().liked} />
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

// 料理の写真(記録の写真、無ければ料理の写真)。無ければ頭文字。行ごと押すと追加するので、写真は押せない飾り
function ChoiceThumb(props: { dish: DishSummary; class: string }) {
  return (
    <Show
      when={props.dish.photoKey}
      fallback={
        <span
          aria-hidden="true"
          class={['flex shrink-0 items-center justify-center rounded-lg bg-brand-50 font-semibold text-brand-700', props.class]}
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
          class={['shrink-0 rounded-lg bg-stone-200 object-cover', props.class]}
        />
      )}
    </Show>
  )
}
