import { useSearchParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal, onSettled } from 'solid-js'
import { agoLabel, formatDay, todayInJapan } from '~/lib/dates'
import { type DishesSearch, type SortKey, parseDishesSearch } from '~/lib/dishes'
import { photoUrl } from '~/lib/photos'
import { getDishes } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { LinkBadge } from '../components/LinkBadge'
import { StarsValue } from '../components/Stars'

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

const chip = (selected: boolean) => [
  'flex min-h-11 shrink-0 items-center rounded-full border px-3',
  selected ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-stone-300 bg-white text-stone-600',
]

export function DishesPage() {
  const [params, setParams] = useSearchParams()
  const search = createMemo(() =>
    parseDishesSearch({ sort: params.sort, q: params.q, min: params.min, cook: params.cook }),
  )
  const data = createMemo(() => getDishes(search()))
  const [draft, setDraft] = createSignal(() => search().q ?? '')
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
  const currentSort = () => search().sort ?? 'rating'

  return (
    <main class="px-4 pt-4">
      <Title text="料理" />
      <div class="mb-3 flex items-center justify-between">
        <h1 class="text-xl font-bold">料理</h1>
        <a href="/record" class="flex min-h-11 items-center pl-3 text-sm font-semibold text-brand-600">
          ＋ 記録する
        </a>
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
              onClick={() => update({ sort: tab.key })}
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
          when={data().dishes.length > 0}
          fallback={<p class="py-10 text-center text-sm text-stone-400">見つかりませんでした</p>}
        >
          <ul class="flex flex-col gap-2">
            <For keyed={(item) => item.id} each={data().dishes}>
              {(dish) => (
                <li>
                  <a
                    href={`/dishes/${encodeURIComponent(dish().id)}`}
                    class="block rounded-xl border border-stone-200 bg-white px-3 py-3 active:bg-stone-50"
                  >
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
                            class="size-14 shrink-0 rounded-lg bg-stone-200 object-cover"
                          />
                        )}
                      </Show>
                      <div class="min-w-0 flex-1">
                        <p class="truncate font-semibold" data-dish-name>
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
                                  最後 {formatDay(last())}・{agoLabel(last(), today)}
                                </span>
                              )}
                            </Show>
                            <For each={dish().memberAverages}>
                              {(m) => (
                                <span>
                                  {memberName(m.memberId)} ★{m.avg.toFixed(1)}
                                </span>
                              )}
                            </For>
                          </div>
                        </Show>
                      </div>
                      <StarsValue value={dish().avgRating} class="text-lg font-semibold" />
                    </div>
                  </a>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Boundary>
    </main>
  )
}
