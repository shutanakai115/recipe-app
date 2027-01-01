import { useNavigate, useSearchParams } from '@solidjs/router'
import { Show, createSignal, untrack } from 'solid-js'
import { dishLabel } from '~/lib/dishes'
import { Title } from '../components/Boundary'
import { BulkImportLink } from '../components/BulkImportLink'
import { Button } from '../components/Button'
import { Icon } from '../components/Icon'
import { HINT } from '../components/looks'
import { NewDishForm, type SavedDish } from '../components/NewDishForm'
import { PickDay } from '../components/PickDaySheet'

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
  const [saved, setSaved] = createSignal<SavedDish | null>(null)

  return (
    <Show
      when={saved()}
      fallback={
        <div class="flex flex-col gap-4">
          <BulkImportLink onOpen={props.onFinish} />
          <NewDishForm
            sharedUrl={props.sharedUrl}
            submitLabel="登録する"
            onOpenRegistered={(dish) => props.onFinish(`/dishes/${encodeURIComponent(dish.id)}`)}
            onSaved={(dish) => {
              setSaved(dish)
            }}
          />
        </div>
      }
    >
      {(dish) => (
        <section class="flex flex-col gap-3" data-dish-saved>
          <p class="font-display text-lg leading-snug">「{dishLabel(dish().name)}」を登録しました</p>
          <Show when={dish().photoError}>
            <p class="text-sm font-black text-accent">写真は送れませんでした。料理の編集から付け直してください</p>
          </Show>
          <p class={[HINT, 'text-sm']}>献立に追加しますか。あとでなら、まだ作っていない料理として残ります</p>
          <PickDay dishId={dish().id} onDone={(date) => props.onFinish(`/?day=${date}`)} />
          <Button size="lg" onClick={() => props.onFinish(`/dishes/${encodeURIComponent(dish().id)}`)}>
            あとで
          </Button>
        </section>
      )}
    </Show>
  )
}
