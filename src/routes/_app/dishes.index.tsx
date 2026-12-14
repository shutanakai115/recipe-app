import { Link, createFileRoute } from '@tanstack/solid-router'
import { For, Show, createSignal, onSettled } from 'solid-js'
import { LinkBadge } from '~/components/LinkBadge'
import { StarsValue } from '~/components/Stars'
import { listDishes } from '~/fns/dishes'
import { agoLabel, formatDay, todayInJapan } from '~/lib/dates'
import { type DishesSearch, type SortKey, parseDishesSearch } from '~/lib/dishes'
import { photoUrl } from '~/lib/photos'

export const Route = createFileRoute('/_app/dishes/')({
  validateSearch: (search: Record<string, unknown>): DishesSearch => parseDishesSearch(search),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listDishes({ data: deps }),
  head: () => ({ meta: [{ title: '料理 | じすいログ' }] }),
  component: DishesPage,
})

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

function DishesPage() {
  const search = Route.useSearch()
  const data = Route.useLoaderData()
  const navigate = Route.useNavigate()
  const [draft, setDraft] = createSignal(() => search().q ?? '')
  const today = todayInJapan()
  let timer: ReturnType<typeof setTimeout> | undefined

  onSettled(() => () => clearTimeout(timer))

  const update = (patch: Partial<DishesSearch>) =>
    navigate({ search: (prev) => parseDishesSearch({ ...prev, ...patch }), replace: true })

  const onSearchInput = (value: string) => {
    setDraft(value)
    clearTimeout(timer)
    timer = setTimeout(() => update({ q: value }), 250)
  }

  const memberName = (id: string) => data().members.find((m) => m.id === id)?.name ?? '?'
  const currentSort = () => search().sort ?? 'rating'

  return (
    <main class="px-4 pt-4">
      <div class="mb-3 flex items-baseline justify-between">
        <h1 class="text-xl font-bold">料理</h1>
        <Link to="/record" class="-my-2 py-2 pl-3 text-sm font-semibold text-brand-600">
          ＋ 記録する
        </Link>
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
              class={[
                'rounded-lg py-1.5',
                currentSort() === tab.key ? 'bg-white font-semibold shadow-sm' : 'text-stone-600',
              ]}
              onClick={() => update({ sort: tab.key })}
            >
              {tab.label}
            </button>
          )}
        </For>
      </div>

      <div class="mb-4 flex gap-2 overflow-x-auto text-sm">
        <For each={minOptions}>
          {(option) => (
            <button
              type="button"
              class={[
                'shrink-0 rounded-full border px-3 py-1',
                search().min === option.value
                  ? 'border-brand-500 bg-brand-50 text-brand-700'
                  : 'border-stone-300 bg-white text-stone-600',
              ]}
              onClick={() => update({ min: option.value })}
            >
              {option.label}
            </button>
          )}
        </For>
      </div>

      <Show
        when={data().dishes.length > 0}
        fallback={<p class="py-10 text-center text-sm text-stone-400">見つかりませんでした</p>}
      >
        <ul class="flex flex-col gap-2">
          <For each={data().dishes}>
            {(dish) => (
              <li>
                <Link
                  to="/dishes/$id"
                  params={{ id: dish.id }}
                  class="block rounded-xl border border-stone-200 bg-white px-3 py-3 active:bg-stone-50"
                >
                  <div class="flex items-start gap-3">
                    <Show when={dish.photoKey}>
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
                        {dish.name}
                      </p>
                      <Show when={dish.referenceUrl}>
                        {(url) => (
                          <div class="mt-1">
                            <LinkBadge url={url()} />
                          </div>
                        )}
                      </Show>
                    </div>
                    <StarsValue value={dish.avgRating} class="text-lg font-semibold" />
                  </div>
                  <Show
                    when={dish.count > 0}
                    fallback={<p class="mt-1 text-xs text-stone-400">未記録</p>}
                  >
                    <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                      <span>{dish.count}回</span>
                      <Show when={dish.lastCookedOn}>
                        {(last) => (
                          <span>
                            最後 {formatDay(last())}・{agoLabel(last(), today)}
                          </span>
                        )}
                      </Show>
                      <For each={dish.memberAverages}>
                        {(m) => (
                          <span>
                            {memberName(m.memberId)} ★{m.avg.toFixed(1)}
                          </span>
                        )}
                      </For>
                    </div>
                  </Show>
                </Link>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </main>
  )
}
