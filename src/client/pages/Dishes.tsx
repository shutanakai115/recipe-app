import { useNavigate, useSearchParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal, flush, onSettled } from 'solid-js'
import { daysAgoText, daysBetween, formatDay, todayInJapan } from '~/lib/dates'
import { DEFAULT_SORT, type DishesSearch, NO_RECIPE, type SortKey, parseDishesSearch, rankDishes, tagIdsOf } from '~/lib/dishes'
import { offersBulkImport } from '~/lib/muse-import'
import { photoUrl } from '~/lib/photos'
import { filterDishes, searchWords } from '~/lib/search'
import type { DishSummary } from '~/worker/queries'
import { getDish, getDishes, getMe, getTags } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { BulkImportLink } from '../components/BulkImportLink'
import { DishFinder } from '../components/DishFinder'
import { Chip } from '../components/Chip'
import { Icon } from '../components/Icon'
import { DishName, LinkBadge, dishInitial } from '../components/LinkBadge'
import { PickDaySheet } from '../components/PickDaySheet'
import { SortTabs } from '../components/SortTabs'
import { CookCount, TagChip } from '../components/Tags'
import { reducedMotion, vtName, waitFor, withViewTransition } from '../motion'

const dustLevel = (days: number) => Math.max(0, Math.min(1, (days - 7) / 113))

async function openDishWithMotion(navigate: (to: string) => void, card: HTMLElement, dishId: string) {
  const photo = card.querySelector<HTMLElement>('[data-dish-photo]')
  const name = card.querySelector<HTMLElement>('[data-dish-name]')
  if (photo) photo.style.viewTransitionName = 'dish-photo'
  if (name) name.style.viewTransitionName = 'dish-name'
  void getDish(dishId).catch(() => undefined)
  await withViewTransition(async () => {
    photo?.style.removeProperty('view-transition-name')
    name?.style.removeProperty('view-transition-name')
    navigate(`/dishes/${encodeURIComponent(dishId)}`)
    await waitFor(() => document.querySelector(`[data-dish-title="${CSS.escape(dishId)}"]`))
  })
}

const chip = (selected: boolean) => [
  'flex min-h-11 shrink-0 items-center rounded-full border px-3',
  selected ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-stone-300 bg-white text-stone-600',
]

const SPINE_COLORS = ['bg-accent', 'bg-highlight', 'bg-done', 'bg-surface', 'bg-counter']
const SPINES = Array.from({ length: 22 }, (_, i) => ({
  color: SPINE_COLORS[i % SPINE_COLORS.length],
  wide: i % 2 === 1,
  height: 60 + ((i * 7) % 24),
  leaning: i === 9,
}))

function Spines() {
  return (
    <div
      aria-hidden="true"
      class="flex h-27 items-end gap-0.75 overflow-hidden border-b-8 border-shelf-board px-4 pt-6"
    >
      <For each={SPINES}>
        {(spine) => (
          <span
            class={[
              'shrink-0 rounded-[2px] border-2 border-ink',
              spine.color,
              spine.wide ? 'w-5' : 'w-3.75',
              spine.leaning && 'origin-bottom -rotate-8',
            ]}
            style={{ height: `${spine.height}px` }}
          />
        )}
      </For>
    </div>
  )
}

export function DishesPage() {
  const [params, setParams] = useSearchParams()
  const search = createMemo(() =>
    parseDishesSearch({ sort: params.sort, q: params.q, tags: params.tags, cook: params.cook, recipe: params.recipe }),
  )
  const data = createMemo(() => getDishes(search().cook ? { cook: search().cook } : {}))
  const tags = createMemo(() => getTags())
  const me = createMemo(() => getMe())
  const cooks = () => me().members.filter((m) => !m.archived)
  const [sort, setSort] = createSignal<SortKey>(() => search().sort ?? DEFAULT_SORT)
  const [draft, setDraft] = createSignal(() => search().q ?? '')
  const tagIds = () => tagIdsOf(search())
  const onlyNoRecipe = () => search().recipe === 'none'
  const noRecipeCount = () => data().dishes.filter((d) => d.lacksRecipe).length
  const ranked = createMemo(() =>
    rankDishes(
      filterDishes(data().dishes, searchWords(draft()), tagIds()).filter((d) => !onlyNoRecipe() || d.lacksRecipe),
      sort(),
    ),
  )
  const [sorting, setSorting] = createSignal(false)
  const [planFor, setPlanFor] = createSignal<{ name: string; id: string } | null>(null)
  const navigate = useNavigate()
  const today = todayInJapan()
  let timer: ReturnType<typeof setTimeout> | undefined

  onSettled(() => () => clearTimeout(timer))

  const update = (patch: Partial<DishesSearch>) => {
    const next = parseDishesSearch({ ...search(), ...patch })
    setParams({ sort: next.sort, q: next.q, tags: next.tags, cook: next.cook, recipe: next.recipe }, { replace: true })
  }

  const onSearchInput = (value: string) => {
    setDraft(value)
    clearTimeout(timer)
    timer = setTimeout(() => update({ q: value }), 250)
  }

  const onTags = (ids: string[]) => update({ tags: ids.join(',') })
  const tagsOn = (dish: DishSummary) =>
    tags().tags.filter((t) => dish.courseTagIds.includes(t.id) || dish.reactions.some((r) => r.tagId === t.id))
  const countOn = (dish: DishSummary, tagId: string) => dish.reactions.find((r) => r.tagId === tagId)?.count

  const changeSort = async (key: SortKey) => {
    if (key === sort()) return
    setSorting(true)
    flush()
    await withViewTransition(() => {
      setSort(key)
    })
    setSorting(false)
    update({ sort: key })
  }

  const openDish = (event: MouseEvent, dishId: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    if (!document.startViewTransition || reducedMotion()) return
    event.preventDefault()
    void openDishWithMotion(navigate, event.currentTarget as HTMLElement, dishId)
  }

  return (
    <main class="px-4 pt-4">
      <Title text="料理の一覧" />
      <header class="-mx-4 -mt-4 mb-4 border-b-[3px] border-ink bg-shelf">
        <Spines />
        <div class="flex items-center justify-between px-4 py-1">
          <h1 class="font-display text-[22px] text-surface [paint-order:stroke_fill] [-webkit-text-stroke:1.8px_var(--color-ink)]">
            料理の一覧
          </h1>
          <a href="/dishes/new" aria-label="料理を登録" class="-mr-1 flex min-h-11 items-center px-1 active:brightness-95">
            <span class="flex items-center gap-0.5 rounded-full border-2 border-ink bg-highlight px-2.5 py-0.5 text-xs font-black text-ink">
              <Icon name="plus" class="size-3.5 [stroke-width:3]" />
              料理
            </span>
          </a>
        </div>
      </header>

      <Boundary>
        <div class="mb-3">
          <DishFinder
            tags={tags().tags}
            text={draft()}
            onText={onSearchInput}
            tagIds={tagIds()}
            onTags={onTags}
            placeholder="料理名・材料・作り方・コメントでさがす"
          />
        </div>
      </Boundary>

      <div class="mb-2">
        <SortTabs value={sort()} onChange={(key) => void changeSort(key)} />
      </div>

      <Boundary>
        <Show when={!search().cook && offersBulkImport(data().dishes.length)}>
          <div class="mb-3">
            <BulkImportLink onOpen={navigate} />
          </div>
        </Show>
        <Show when={cooks().length > 1}>
          <div class="mb-4 flex gap-2 overflow-x-auto text-sm" role="group" aria-label="作った人">
            <button
              type="button"
              class={chip(search().cook === undefined)}
              onClick={() => update({ cook: undefined })}
            >
              作った人すべて
            </button>
            <For keyed={(item) => item.id} each={cooks()}>
              {(member) => (
                <button
                  type="button"
                  class={chip(search().cook === member().id)}
                  onClick={() => update({ cook: member().id })}
                >
                  {member().name}が作った
                </button>
              )}
            </For>
          </div>
        </Show>

        <Show when={noRecipeCount() > 0 || onlyNoRecipe()}>
          <div class="mb-4 flex text-sm">
            <button
              type="button"
              aria-pressed={onlyNoRecipe() ? 'true' : 'false'}
              class={chip(onlyNoRecipe())}
              onClick={() => update({ recipe: onlyNoRecipe() ? undefined : 'none' })}
            >
              {NO_RECIPE}の料理({noRecipeCount()})
            </button>
          </div>
        </Show>

        <Show
          when={ranked().length > 0}
          fallback={<p class="py-10 text-center text-sm text-stone-400">見つかりませんでした</p>}
        >
          <ul class="flex flex-col gap-2">
            <For keyed={(item) => item.id} each={ranked()}>
              {(dish) => (
                <li
                  class="relative"
                  style={{ 'view-transition-name': sorting() ? vtName('dish', dish().id) : undefined }}
                >
                  <a
                    href={`/dishes/${encodeURIComponent(dish().id)}`}
                    class="relative isolate block overflow-hidden rounded-xl border border-stone-200 bg-white px-3 pt-3 active:bg-stone-50"
                    onClick={(e) => openDish(e, dish().id)}
                  >
                    <Show when={dish().lastCookedOn}>
                      {(last) => (
                        <span
                          aria-hidden="true"
                          data-dust
                          class="dust pointer-events-none absolute inset-0 -z-10"
                          style={{ opacity: dustLevel(daysBetween(last(), today)) }}
                        />
                      )}
                    </Show>
                    <div class="flex items-start gap-3">
                      <Show
                        when={dish().photoKey}
                        fallback={
                          <span
                            aria-hidden="true"
                            class="flex size-14 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-lg font-semibold text-brand-700"
                          >
                            {dishInitial(dish().name, dish().referenceUrl)}
                          </span>
                        }
                      >
                        {(key) => (
                          <img
                            src={photoUrl(key(), 'thumb')}
                            alt=""
                            loading="lazy"
                            data-dish-photo
                            class="size-14 shrink-0 rounded-lg bg-stone-200 object-cover"
                          />
                        )}
                      </Show>
                      <div class="min-w-0 flex-1">
                        <p class="w-fit max-w-full truncate font-semibold" data-dish-name>
                          <DishName name={dish().name} url={null} />
                        </p>
                        <Show when={dish().referenceUrl}>
                          {(url) => (
                            <div class="mt-1">
                              <LinkBadge url={url()} />
                            </div>
                          )}
                        </Show>
                        <Show when={dish().lacksRecipe}>
                          <Chip class="mt-1 border-dashed text-ink/70">{NO_RECIPE}</Chip>
                        </Show>
                        <Show when={dish().courseTagIds.length + dish().reactions.length > 0}>
                          <div class="mt-1 flex flex-wrap gap-1" data-dish-tags>
                            <For keyed={(t) => t.id} each={tagsOn(dish())}>
                              {(tag) => <TagChip tag={tag()} count={countOn(dish(), tag().id)} />}
                            </For>
                          </div>
                        </Show>
                        <Show
                          when={dish().count > 0}
                          fallback={<p class="mt-1 text-xs text-stone-400">未記録</p>}
                        >
                          <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                            <Show when={dish().lastCookedOn}>
                              {(last) => (
                                <span>
                                  最後 {formatDay(last())}・{daysAgoText(last(), today)}
                                </span>
                              )}
                            </Show>
                          </div>
                        </Show>
                      </div>
                      <CookCount count={dish().count} class="text-lg font-semibold" />
                    </div>
                    <div class="flex min-h-11 items-center pl-[4.25rem] pr-32 text-xs">
                      <Show when={dish().nextPlannedOn}>
                        {(next) => (
                          <span class="rounded-full border border-dashed border-brand-500 px-2 py-0.5 text-brand-700">
                            次の予定 {formatDay(next())}
                          </span>
                        )}
                      </Show>
                    </div>
                  </a>
                  <button
                    type="button"
                    class="absolute bottom-0 right-0 flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-brand-600 active:bg-brand-50"
                    onClick={() => setPlanFor({ id: dish().id, name: dish().name })}
                  >
                    <Icon name="plus" class="size-4" />
                    献立に追加
                  </button>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Boundary>
      <Show when={planFor()}>
        {(dish) => <PickDaySheet dishId={dish().id} dishName={dish().name} onClose={() => setPlanFor(null)} />}
      </Show>
    </main>
  )
}
