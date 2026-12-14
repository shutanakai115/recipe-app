import { useNavigate, useSearchParams } from '@solidjs/router'
import { Show, createSignal, untrack } from 'solid-js'
import { DEFAULT_DISH_SERVINGS, dishLabel } from '~/lib/dishes'
import { client, send } from '../api'
import { Title } from '../components/Boundary'
import { DishForm } from '../components/DishForm'
import { PickDaySheet } from '../components/PickDaySheet'

// 料理の登録。?url= で開くとリンクが入っている(共有から来たとき)。保存したら「予定に入れる / あとで」
export function NewDishPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [saved, setSaved] = createSignal<{ id: string; name: string } | null>(null)
  const [picking, setPicking] = createSignal(false)
  // 共有から来たリンクは開いたときの値だけを使う
  const sharedUrl = untrack(() => (typeof params.url === 'string' ? params.url : ''))

  return (
    <main class="px-4 pt-4">
      <Title text="料理を登録" />
      <a href="/dishes" class="flex min-h-11 w-fit items-center pr-3 text-sm text-stone-500">
        ← 献立を考える
      </a>
      <h1 class="mb-4 mt-1 text-xl font-bold">料理を登録</h1>
      <Show
        when={saved()}
        fallback={
          <DishForm
            initial={{
              name: '',
              referenceUrl: sharedUrl,
              servings: DEFAULT_DISH_SERVINGS,
              ingredients: [],
              memo: null,
            }}
            submitLabel="登録する"
            onSubmit={async (dish) => {
              const result = await send(() => client.api.dishes.$post({ json: dish }))
              setSaved({ id: result.id, name: dish.name?.trim() ?? '' })
            }}
          />
        }
      >
        {(dish) => (
          <section class="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4" data-dish-saved>
            <p class="text-lg font-bold">「{dishLabel(dish().name)}」を登録しました</p>
            <p class="text-sm text-stone-500">予定に入れますか。あとでなら、まだ作っていない料理として残ります</p>
            <button
              type="button"
              class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700"
              onClick={() => setPicking(true)}
            >
              予定に入れる(日を選ぶ)
            </button>
            <button
              type="button"
              class="min-h-12 rounded-xl border border-stone-300 font-semibold text-stone-700 active:bg-stone-50"
              onClick={() => navigate(`/dishes/${encodeURIComponent(dish().id)}`)}
            >
              あとで
            </button>
            <Show when={picking()}>
              <PickDaySheet
                dishId={dish().id}
                dishName={dish().name}
                onClose={() => setPicking(false)}
                onDone={(date) => navigate(`/?day=${date}`)}
              />
            </Show>
          </section>
        )}
      </Show>
    </main>
  )
}
