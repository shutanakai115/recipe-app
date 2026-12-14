import { Link, createFileRoute, useRouter } from '@tanstack/solid-router'
import { For, Show } from 'solid-js'
import { ConfirmButton } from '~/components/ConfirmButton'
import { ReferenceLink } from '~/components/LinkBadge'
import { LogRatings } from '~/components/LogRatings'
import { LogPhotoActions, PhotoThumb } from '~/components/Photo'
import { StarsValue } from '~/components/Stars'
import { getDish } from '~/fns/dishes'
import { deleteLog } from '~/fns/logs'
import { agoLabel, formatDay, todayInJapan } from '~/lib/dates'

export const Route = createFileRoute('/_app/dishes/$id/')({
  loader: ({ params }) => getDish({ data: { id: params.id } }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.dish.name ?? '料理'} | じすいログ` }],
  }),
  component: DishPage,
})

function DishPage() {
  const data = Route.useLoaderData()
  const router = useRouter()
  const today = todayInJapan()
  const dish = () => data().dish
  const memberName = (id: string) => data().members.find((m) => m.id === id)?.name ?? '?'
  const activeAverages = () =>
    dish().memberAverages.filter((a) => data().members.some((m) => m.id === a.memberId && !m.archived))

  const removeLog = async (logId: string) => {
    await deleteLog({ data: { logId } })
    await router.invalidate()
  }

  return (
    <main class="px-4 pt-4">
      <div class="mb-1 flex items-center justify-between">
        <Link to="/dishes" class="text-sm text-stone-500">
          ← 一覧
        </Link>
        <Link
          to="/dishes/$id/edit"
          params={{ id: dish().id }}
          class="text-sm font-semibold text-brand-600"
        >
          編集
        </Link>
      </div>
      <h1 class="mb-3 text-2xl font-bold">{dish().name}</h1>

      <Show when={dish().referenceUrl}>
        {(url) => (
          <div class="mb-4">
            <ReferenceLink url={url()} />
          </div>
        )}
      </Show>

      <section class="mb-4 grid grid-cols-3 gap-2 rounded-xl border border-stone-200 bg-white p-3 text-center">
        <div>
          <p class="text-xs text-stone-500">平均</p>
          <StarsValue value={dish().avgRating} class="text-lg font-semibold" />
        </div>
        <div>
          <p class="text-xs text-stone-500">作った回数</p>
          <p class="text-lg font-semibold">{dish().count}回</p>
        </div>
        <div>
          <p class="text-xs text-stone-500">最後</p>
          <p class="text-sm font-semibold">
            {dish().lastCookedOn ? agoLabel(dish().lastCookedOn!, today) : '未記録'}
          </p>
        </div>
        <Show when={activeAverages().length > 0}>
          <div class="col-span-3 flex flex-wrap justify-center gap-x-4 gap-y-1 border-t border-stone-100 pt-2 text-sm text-stone-600">
            <For each={activeAverages()}>
              {(m) => (
                <span>
                  {memberName(m.memberId)} <StarsValue value={m.avg} />
                </span>
              )}
            </For>
          </div>
        </Show>
      </section>

      <Show when={dish().ingredients.length > 0}>
        <section class="mb-4">
          <h2 class="mb-1.5 text-sm font-semibold text-stone-600">材料</h2>
          <ul class="flex flex-wrap gap-1.5">
            <For each={dish().ingredients}>
              {(item) => (
                <li class="rounded-full bg-stone-200 px-2.5 py-0.5 text-sm text-stone-700">
                  {item}
                </li>
              )}
            </For>
          </ul>
        </section>
      </Show>

      <Show when={dish().memo}>
        <section class="mb-4">
          <h2 class="mb-1.5 text-sm font-semibold text-stone-600">メモ</h2>
          <p class="whitespace-pre-wrap text-sm">{dish().memo}</p>
        </section>
      </Show>

      <section>
        <h2 class="mb-1.5 text-sm font-semibold text-stone-600">作った記録</h2>
        <Show
          when={data().logs.length > 0}
          fallback={<p class="text-sm text-stone-400">まだ記録がありません</p>}
        >
          <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
            <For each={data().logs}>
              {(log) => (
                <li class="flex items-start gap-3 px-3 py-2.5">
                  <Show when={log.photoKey}>
                    {(key) => <PhotoThumb photoKey={key()} alt={`${formatDay(log.cookedOn)}の${dish().name}`} />}
                  </Show>
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-medium">{formatDay(log.cookedOn)}</p>
                    <LogRatings ratings={log.ratings} members={data().members} />
                    <Show when={log.comment}>
                      <p class="mt-0.5 text-sm text-stone-500">{log.comment}</p>
                    </Show>
                    <LogPhotoActions logId={log.id} photoKey={log.photoKey} />
                  </div>
                  <ConfirmButton
                    label="削除"
                    confirmLabel="削除する"
                    onConfirm={() => removeLog(log.id)}
                  />
                </li>
              )}
            </For>
          </ul>
        </Show>
      </section>
    </main>
  )
}
