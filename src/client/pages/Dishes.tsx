import { useNavigate, useSearchParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal, flush, onSettled } from 'solid-js'
import { daysAgoText, daysBetween, formatDay, todayInJapan } from '~/lib/dates'
import { type DishesSearch, type SortKey, parseDishesSearch, rankDishes } from '~/lib/dishes'
import { photoUrl } from '~/lib/photos'
import { getDish, getDishes } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { LinkBadge } from '../components/LinkBadge'
import { PlanSheet } from '../components/PlanSheet'
import { StarsValue } from '../components/Stars'
import { reducedMotion, vtName, waitFor, withViewTransition } from '../motion'

const sortTabs: { key: SortKey; label: string }[] = [
  { key: 'rating', label: '★が高い' },
  { key: 'stale', label: 'ご無沙汰' },
  { key: 'count', label: 'よく作る' },
]

const minOptions = [
  { value: undefined, label: '★すべて' },
  { value: 3, label: '★3以上' },
  { value: 4, label: '★4以上' },
  { value: 4.5, label: '★4.5以上' },
]

// ご無沙汰の埃。最後に作ってから7日を過ぎると付きはじめ、120日でいちばん濃くなる。文字の後ろの地にだけ付ける
const dustLevel = (days: number) => Math.max(0, Math.min(1, (days - 7) / 113))

// 一覧のカード → 料理の詳細で、写真と料理名が詳細の上へ移る。詳細の側は同じ名前を付けて待っている
async function openDishWithMotion(navigate: (to: string) => void, card: HTMLElement, dishId: string) {
  const photo = card.querySelector<HTMLElement>('[data-dish-photo]')
  const name = card.querySelector<HTMLElement>('[data-dish-name]')
  if (photo) photo.style.viewTransitionName = 'dish-photo'
  if (name) name.style.viewTransitionName = 'dish-name'
  // 読み込みを先に始めて、画面が止まる時間を短くする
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

export function DishesPage() {
  const [params, setParams] = useSearchParams()
  const search = createMemo(() =>
    parseDishesSearch({ sort: params.sort, q: params.q, min: params.min, cook: params.cook }),
  )
  // 並びは画面で決める(サーバーの rankDishes と同じ規則)。切り替えたときにカードが新しい位置へ滑るよう、
  // 読み直しを待たずに並べ替える
  const fetchSearch = createMemo(() => {
    const { sort: _sort, ...rest } = search()
    return rest
  })
  const data = createMemo(() => getDishes(fetchSearch()))
  const [sort, setSort] = createSignal<SortKey>(() => search().sort ?? 'rating')
  const ranked = createMemo(() => rankDishes(data().dishes, { sort: sort(), min: search().min }))
  const [sorting, setSorting] = createSignal(false)
  const [planFor, setPlanFor] = createSignal<{ name: string; id: string } | null>(null)
  const [draft, setDraft] = createSignal(() => search().q ?? '')
  const navigate = useNavigate()
  const today = todayInJapan()
  let timer: ReturnType<typeof setTimeout> | undefined

  onSettled(() => () => clearTimeout(timer))

  const update = (patch: Partial<DishesSearch>) => {
    const next = parseDishesSearch({ ...search(), ...patch })
    setParams(
      { sort: next.sort, q: next.q, min: next.min === undefined ? undefined : String(next.min), cook: next.cook },
      { replace: true },
    )
  }

  const onSearchInput = (value: string) => {
    setDraft(value)
    clearTimeout(timer)
    timer = setTimeout(() => update({ q: value }), 250)
  }

  const memberName = (id: string) => data().members.find((m) => m.id === id)?.name ?? '?'
  const currentSort = () => sort()

  // 並び替え: 切り替えるとカードが新しい位置へ滑る。動かす間だけ各カードに名前を付ける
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
      <Title text="料理" />
      <div class="mb-3 flex items-center justify-between">
        <h1 class="text-xl font-bold">料理</h1>
        <div class="flex items-center">
          <a href="/record" class="flex min-h-11 items-center px-3 text-sm font-semibold text-brand-600">
            ＋ 記録する
          </a>
          <a
            href="/settings"
            aria-label="設定"
            class="-mr-2 flex size-11 items-center justify-center rounded-lg text-xl text-stone-500 active:bg-stone-100"
          >
            ⚙
          </a>
        </div>
      </div>

      <input
        type="search"
        placeholder="料理名・材料でさがす"
        class="mb-3 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500"
        value={draft()}
        onInput={(e) => onSearchInput(e.currentTarget.value)}
      />

      <div class="mb-2 grid grid-cols-3 rounded-xl bg-stone-200 p-1 text-sm">
        <For each={sortTabs}>
          {(tab) => (
            <button
              type="button"
              aria-pressed={currentSort() === tab.key ? 'true' : 'false'}
              class={[
                'min-h-10 rounded-lg',
                currentSort() === tab.key ? 'bg-white font-semibold shadow-sm' : 'text-stone-600',
              ]}
              onClick={() => void changeSort(tab.key)}
            >
              {tab.label}
            </button>
          )}
        </For>
      </div>

      <div class="mb-2 flex gap-2 overflow-x-auto text-sm">
        <For each={minOptions}>
          {(option) => (
            <button
              type="button"
              class={chip(search().min === option.value)}
              onClick={() => update({ min: option.value })}
            >
              {option.label}
            </button>
          )}
        </For>
      </div>

      <Boundary>
        <Show when={data().members.length > 1}>
          <div class="mb-4 flex gap-2 overflow-x-auto text-sm" role="group" aria-label="作った人">
            <button
              type="button"
              class={chip(search().cook === undefined)}
              onClick={() => update({ cook: undefined })}
            >
              作った人すべて
            </button>
            <For keyed={(item) => item.id} each={data().members}>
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
                      {/* 写真の無い料理も同じ幅を空けて、名前の左端をそろえる */}
                      <Show
                        when={dish().photoKey}
                        fallback={
                          <span
                            aria-hidden="true"
                            class="flex size-14 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-lg font-semibold text-brand-700"
                          >
                            {Array.from(dish().name)[0]}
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
                          {dish().name}
                        </p>
                        <Show when={dish().referenceUrl}>
                          {(url) => (
                            <div class="mt-1">
                              <LinkBadge url={url()} />
                            </div>
                          )}
                        </Show>
                        <Show
                          when={dish().count > 0}
                          fallback={<p class="mt-1 text-xs text-stone-400">未記録</p>}
                        >
                          <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                            <span>{dish().count}回</span>
                            <Show when={dish().lastCookedOn}>
                              {(last) => (
                                <span>
                                  最後 {formatDay(last())}・{daysAgoText(last(), today)}
                                </span>
                              )}
                            </Show>
                            <For keyed={(m) => m.memberId} each={dish().memberAverages}>
                              {(m) => (
                                <span>
                                  {memberName(m().memberId)} ★{m().avg.toFixed(1)}
                                </span>
                              )}
                            </For>
                          </div>
                        </Show>
                      </div>
                      <StarsValue value={dish().avgRating} class="text-lg font-semibold" />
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
                    class="absolute bottom-0 right-0 flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-brand-600 active:bg-brand-50"
                    onClick={() => setPlanFor({ id: dish().id, name: dish().name })}
                  >
                    ＋ 予定に入れる
                  </button>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Boundary>
      <Show when={planFor()}>
        {(dish) => (
          <PlanDishSheet dishId={dish().id} name={dish().name} onClose={() => setPlanFor(null)} />
        )}
      </Show>
    </main>
  )
}

// 一覧のカードから「予定に入れる」。材料は料理の詳細から読む
function PlanDishSheet(props: { dishId: string; name: string; onClose: () => void }) {
  const detail = createMemo(() => getDish(props.dishId))
  return (
    <Boundary>
      <PlanSheet
        dish={{ name: props.name, ingredients: detail().dish.ingredients }}
        onClose={() => props.onClose()}
      />
    </Boundary>
  )
}
