import { useParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { agoLabel, formatDay, todayInJapan } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { amountLabel } from '~/lib/ingredients'
import { photoUrl } from '~/lib/photos'
import { client, getDish, send } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { ConfirmButton } from '../components/ConfirmButton'
import { DishName, ReferenceLink } from '../components/LinkBadge'
import { LogCooks, LogRatings } from '../components/LogRatings'
import { LogPhotoActions, PhotoThumb } from '../components/Photo'
import { PlanRow } from '../components/PlanRow'
import { PickDaySheet } from '../components/PickDaySheet'
import { StarsValue } from '../components/Stars'

export function DishPage() {
  const params = useParams<{ id: string }>()
  const data = createMemo(() => getDish(params.id))
  const today = todayInJapan()
  const dish = () => data().dish
  const memberName = (id: string) => data().members.find((m) => m.id === id)?.name ?? '?'
  const activeAverages = () =>
    dish().memberAverages.filter((a) =>
      data().members.some((m) => m.id === a.memberId && !m.archived),
    )

  const [planning, setPlanning] = createSignal(false)

  const removeLog = (logId: string) =>
    send(() => client.api.logs[':id'].$delete({ param: { id: logId } }))

  return (
    <main class="px-4 pt-4">
      <Boundary>
        <Title text={dishLabel(dish().name)} />
        <div class="mb-1 flex items-center justify-between">
          <a href="/dishes" class="flex min-h-11 items-center pr-3 text-sm text-stone-500">
            ← 献立を考える
          </a>
          <a
            href={`/dishes/${encodeURIComponent(dish().id)}/edit`}
            class="flex min-h-11 items-center pl-3 text-sm font-semibold text-brand-600"
          >
            編集
          </a>
        </div>
        {/* 一覧のカードから開いたとき、写真と料理名がここへ移る(view-transition-name を一覧の側と合わせる) */}
        <Show when={dish().photoKey}>
          {(key) => (
            <img
              src={photoUrl(key(), 'thumb')}
              alt=""
              class="mb-3 aspect-[4/3] max-h-56 w-full rounded-xl bg-stone-200 object-cover"
              style={{ 'view-transition-name': 'dish-photo' }}
            />
          )}
        </Show>
        <h1
          class="mb-3 w-fit max-w-full text-2xl font-bold break-words"
          data-dish-title={dish().id}
          style={{ 'view-transition-name': 'dish-name' }}
        >
          <DishName name={dish().name} url={dish().referenceUrl} />
        </h1>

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
              <For keyed={(m) => m.memberId} each={activeAverages()}>
                {(m) => (
                  <span>
                    {memberName(m().memberId)} <StarsValue value={m().avg} />
                  </span>
                )}
              </For>
            </div>
          </Show>
        </section>

        <section class="mb-4">
          <div class="mb-1.5 flex items-center justify-between">
            <h2 class="text-sm font-semibold text-stone-600">この料理の予定</h2>
            <button
              type="button"
              class="flex min-h-11 items-center pl-3 text-sm font-semibold text-brand-600"
              onClick={() => setPlanning(true)}
            >
              ＋ 予定に入れる
            </button>
          </div>
          <Show
            when={data().plans.length > 0}
            fallback={<p class="text-sm text-stone-400">予定はありません</p>}
          >
            <ul class="divide-y divide-stone-200 rounded-xl border border-dashed border-stone-300 bg-white">
              <For keyed={(item) => item.id} each={data().plans}>
                {(plan) => (
                  <PlanRow
                    plan={plan()}
                    showDate={formatDay(plan().plannedOn)}
                    past={plan().plannedOn < today}
                  />
                )}
              </For>
            </ul>
          </Show>
        </section>

        <Show when={dish().ingredients.length > 0}>
          <section class="mb-4">
            <h2 class="mb-1.5 text-sm font-semibold text-stone-600">
              材料<span class="ml-2 text-xs font-normal text-stone-500">{dish().servings}人分</span>
            </h2>
            <ul class="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white" data-ingredients>
              <For each={dish().ingredients}>
                {(item) => (
                  <li class="flex items-baseline justify-between gap-3 px-3 py-2 text-sm">
                    <span class="min-w-0 break-words">
                      {item.name}
                      <Show when={item.note}>
                        <span class="ml-1 text-xs text-stone-500">({item.note})</span>
                      </Show>
                    </span>
                    <span class="shrink-0 tabular-nums text-stone-600">{amountLabel(item.amount, item.unit)}</span>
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
              <For keyed={(item) => item.id} each={data().logs}>
                {(log) => (
                  <li class="flex items-start gap-3 px-3 py-2.5">
                    <Show when={log().photoKey}>
                      {(key) => (
                        <PhotoThumb
                          photoKey={key()}
                          alt={`${formatDay(log().cookedOn)}の${dishLabel(dish().name)}`}
                        />
                      )}
                    </Show>
                    <div class="min-w-0 flex-1">
                      <p class="text-sm font-medium">{formatDay(log().cookedOn)}</p>
                      <LogRatings ratings={log().ratings} members={data().members} />
                      <LogCooks cooks={log().cooks} members={data().members} />
                      <Show when={log().comment}>
                        <p class="mt-0.5 text-sm text-stone-500">{log().comment}</p>
                      </Show>
                      <LogPhotoActions logId={log().id} photoKey={log().photoKey} />
                    </div>
                    <ConfirmButton
                      label="削除"
                      confirmLabel="削除する"
                      onConfirm={() => removeLog(log().id)}
                    />
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </section>
        <Show when={planning()}>
          <PickDaySheet dishId={dish().id} dishName={dish().name} onClose={() => setPlanning(false)} />
        </Show>
      </Boundary>
    </main>
  )
}
