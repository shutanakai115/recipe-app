import { revalidate } from '@solidjs/router'
import { For, Show, createMemo, createSignal, flush, onSettled, untrack } from 'solid-js'
import { addDays, daysAgoText, formatDay } from '~/lib/dates'
import { DEFAULT_SORT, type SortKey, rankDishes } from '~/lib/dishes'
import { photoUrl } from '~/lib/photos'
import { filterDishes, foldKana, searchWords } from '~/lib/search'
import { DEFAULT_MEAL_SLOT, type MealSlot } from '~/lib/meal-slots'
import type { DishSummary } from '~/worker/queries'
import { houseToday, mealSlotNow } from '../house-today'
import { client, errorMessage, getChoices, send } from '../api'
import { EASE_OUT, animate } from '../motion'
import { Boundary } from './Boundary'
import { Button } from './Button'
import { DishFinder, TagFilters } from './DishFinder'
import { Icon } from './Icon'
import { DASHED_ACTION, ERROR, HINT, LABEL, LIST, TEXT_ACTION, toggleChip } from './looks'
import { DishName, dishInitial } from './LinkBadge'
import { PhotoSlot, usePhotos } from './LogPhotos'
import { Sheet } from './Sheet'
import { SortTabs } from './SortTabs'
import { CookCount, MealPicker } from './Tags'
import { TextInput } from './TextInput'

const SUGGEST_SHOWN = 3
const QUICK_DAYS = 7
const PHOTO = 'photo'
const NAME_FIELD = '[data-dish-name] input'

export type Placed = { date: string; meal: MealSlot; name: string }

export function PlaceDishSheet(props: {
  date: string
  pickDay?: boolean
  inRoom?: boolean
  onClose: () => void
  onPlaced?: (placed: Placed) => void
}) {
  const byName = () => !props.pickDay && props.date === houseToday()
  return (
    <Sheet
      title={props.pickDay ? '献立に追加' : `${byName() ? '今日' : formatDay(props.date)}の献立に追加`}
      focus={byName() ? NAME_FIELD : undefined}
      inRoom={props.inRoom}
      onClose={props.onClose}
    >
      <Boundary>
        <PlaceDish
          date={props.date}
          pickDay={props.pickDay ?? false}
          byName={byName()}
          onDone={(placed) => {
            props.onPlaced?.(placed)
            props.onClose()
          }}
        />
      </Boundary>
    </Sheet>
  )
}

export const shortDay = (day: string, today: string) =>
  day === today ? '今日' : day === addDays(today, 1) ? '明日' : formatDay(day)

function DayPicker(props: { value: string; onChange: (day: string) => void }) {
  const today = houseToday()
  const first = untrack(() => props.value)
  const quick = Array.from({ length: QUICK_DAYS }, (_, i) => addDays(today, i))
  const days = quick.includes(first) ? quick : [first, ...quick]
  return (
    <fieldset class="flex flex-col gap-1.5" data-place-day>
      <legend class={[LABEL, 'mb-1']}>作る日</legend>
      <div class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <For each={days}>
          {(day) => (
            <button
              type="button"
              aria-pressed={props.value === day ? 'true' : 'false'}
              class={toggleChip(props.value === day)}
              onClick={() => props.onChange(day)}
            >
              {shortDay(day, today)}
              <Show when={day === today || day === addDays(today, 1)}>
                <span class="text-xs opacity-70">{formatDay(day)}</span>
              </Show>
            </button>
          )}
        </For>
        <label class={[toggleChip(!days.includes(props.value)), 'gap-1 pr-1']}>
          ほかの日
          <input
            type="date"
            class="min-h-9 min-w-0 bg-transparent text-sm font-black outline-none"
            value={props.value}
            onInput={(e) => e.currentTarget.value && props.onChange(e.currentTarget.value)}
          />
        </label>
      </div>
    </fieldset>
  )
}

function PlaceDish(props: { date: string; pickDay: boolean; byName: boolean; onDone: (placed: Placed) => void }) {
  const [date, setDate] = createSignal(untrack(() => props.date))
  const data = createMemo(() => getChoices(date()))
  const today = houseToday()
  const [query, setQuery] = createSignal('')
  const [tagIds, setTagIds] = createSignal<string[]>([])
  const [sort, setSort] = createSignal<SortKey>(DEFAULT_SORT)
  const [meal, setMeal] = createSignal<MealSlot>(untrack(() => (props.byName ? mealSlotNow() : DEFAULT_MEAL_SLOT)))
  const [offset, setOffset] = createSignal(0)
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const photos = usePhotos()
  const hasPhoto = () => photos.photos()[PHOTO] !== undefined
  let suggestList: HTMLUListElement | undefined
  let nameField: HTMLDivElement | undefined
  onSettled(() => nameField?.querySelector('input')?.focus())

  const q = () => query().trim()
  const searching = () => q() !== '' || tagIds().length > 0
  const matches = createMemo(() => rankDishes(filterDishes(data().dishes, searchWords(query()), tagIds()), sort()))
  const exact = () => data().dishes.find((d) => foldKana(d.name) === foldKana(q()))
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

  const place = async (dish: { dishId?: string; name: string }) => {
    if (busy() || photos.busy()) return
    setBusy(true)
    setError(null)
    const plannedOn = date()
    const chosen = dish.dishId ? { dishId: dish.dishId } : { name: dish.name }
    try {
      if (hasPhoto()) {
        const { logId } = await send(
          () => client.api.meals.cooked.$post({ json: { date: plannedOn, meal: meal(), dish: chosen } }),
          { revalidate: false },
        )
        await photos.upload([{ key: PHOTO, logId }])
        revalidate()
      } else {
        await send(() => client.api.plans.$post({ json: { plannedOn, meal: meal(), ...chosen } }))
      }
      props.onDone({ date: plannedOn, meal: meal(), name: dish.name })
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  const newName = () => props.byName && q() !== '' && tagIds().length === 0 && matches().length === 0
  const placeTyped = () => {
    const known = exact()
    return place(known ? { dishId: known.id, name: known.name } : { name: q() })
  }

  const detail = (d: DishSummary) => (d.lastCookedOn ? daysAgoText(d.lastCookedOn, today) : '未記録')

  return (
    <div class="flex flex-col gap-4">
      <Show when={props.pickDay}>
        <DayPicker value={date()} onChange={setDate} />
      </Show>
      <Show when={props.byName}>
        <div ref={(el) => (nameField = el)} class="flex flex-col gap-1.5 pt-1" data-dish-name>
          <TextInput
            aria-label="料理名"
            placeholder="料理名"
            autocomplete="off"
            maxlength={100}
            value={query()}
            onValueChange={(value) => setQuery(value)}
          />
          <PhotoSlot photos={photos} key={PHOTO} disabled={busy()} label="できあがりの写真" />
        </div>
      </Show>
      <MealPicker selected={meal()} onChange={setMeal} />
      <Show when={props.byName}>
        <Button
          variant="primary"
          size="lg"
          disabled={busy() || q() === '' || photos.busy() !== null}
          onClick={() => void placeTyped()}
        >
          {hasPhoto() ? '作った！' : 'これから作る'}
        </Button>
        <Show when={error()}>{(message) => <p class={ERROR}>{message()}</p>}</Show>
      </Show>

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
                    onClick={() => void place({ dishId: dish().id, name: dish().name })}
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

      <Show when={!newName()}>
        <section aria-label="料理をさがす">
          <Show
            when={props.byName}
            fallback={
              <DishFinder
                tags={data().tags}
                text={query()}
                onText={setQuery}
                tagIds={tagIds()}
                onTags={setTagIds}
                placeholder="料理名・材料・作り方・コメント・新しい名前"
              />
            }
          >
            <div class="flex flex-col gap-2">
              <TagFilters tags={data().tags} text={query()} onText={setQuery} tagIds={tagIds()} onTags={setTagIds} />
            </div>
          </Show>
          <Show when={!props.byName && q() && !exact()}>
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

        <Show when={!props.byName && error()}>{(message) => <p class={ERROR}>{message()}</p>}</Show>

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
                      onClick={() => void place({ dishId: dish().id, name: dish().name })}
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
      </Show>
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
