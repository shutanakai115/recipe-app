import { useNavigate, useSearchParams } from '@solidjs/router'
import { Show, createSignal, untrack } from 'solid-js'
import { DEFAULT_DISH_SERVINGS, dishLabel } from '~/lib/dishes'
import { client, send } from '../api'
import { Title } from '../components/Boundary'
import { DishForm } from '../components/DishForm'
import { Icon } from '../components/Icon'
import { PickDay } from '../components/PickDaySheet'
import { uploadDishPhoto } from '../photo-upload'

export function NewDishPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const sharedUrl = untrack(() => (typeof params.url === 'string' ? params.url : ''))

  return (
    <main class="px-4 pt-4">
      <Title text="料理を登録" />
      <a href="/dishes" class="flex min-h-11 w-fit items-center gap-0.5 pr-3 text-sm text-stone-500">
        <Icon name="chevronLeft" class="size-4" />
        料理の一覧
      </a>
      <h1 class="mb-4 mt-1 text-xl font-bold">料理を登録</h1>
      <NewDishFlow sharedUrl={sharedUrl} onFinish={(to) => navigate(to)} />
    </main>
  )
}

export function NewDishFlow(props: { sharedUrl: string; onFinish: (to: string) => void }) {
  const [saved, setSaved] = createSignal<{ id: string; name: string; photoError: boolean } | null>(null)

  return (
    <Show
      when={saved()}
      fallback={
        <DishForm
          initial={{
            name: '',
            referenceUrl: props.sharedUrl,
            servings: DEFAULT_DISH_SERVINGS,
            ingredients: [],
            memo: null,
            ownPhotoKey: null,
            tagIds: [],
          }}
          importInitialLink
          pasteLabel="コピーしたリンクで登録"
          onOpenRegistered={(id) => props.onFinish(`/dishes/${encodeURIComponent(id)}`)}
          submitLabel="登録する"
          onSubmit={async (dish, photo) => {
            const result = await send(() => client.api.dishes.$post({ json: dish }))
            const photoError =
              photo.kind === 'new'
                ? await uploadDishPhoto(result.id, photo.photo, null).then(
                    () => false,
                    () => true,
                  )
                : false
            setSaved({ id: result.id, name: dish.name?.trim() ?? '', photoError })
          }}
        />
      }
    >
      {(dish) => (
        <section class="flex flex-col gap-3" data-dish-saved>
          <p class="text-lg font-bold">「{dishLabel(dish().name)}」を登録しました</p>
          <Show when={dish().photoError}>
            <p class="text-sm text-amber-800">写真は送れませんでした。料理の編集から付け直してください</p>
          </Show>
          <p class="text-sm text-stone-500">献立に追加しますか。あとでなら、まだ作っていない料理として残ります</p>
          <PickDay dishId={dish().id} onDone={(date) => props.onFinish(`/?day=${date}`)} />
          <button
            type="button"
            class="min-h-12 rounded-xl border border-stone-300 font-semibold text-stone-700 active:bg-stone-50"
            onClick={() => props.onFinish(`/dishes/${encodeURIComponent(dish().id)}`)}
          >
            あとで
          </button>
        </section>
      )}
    </Show>
  )
}
