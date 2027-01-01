import { useParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { agoLabel, formatDay, todayInJapan } from '~/lib/dates'
import { NO_RECIPE, dishLabel, lacksRecipe } from '~/lib/dishes'
import { amountLabel } from '~/lib/ingredients'
import { photoUrl } from '~/lib/photos'
import { client, getDish, getMe, getTags, send } from '../api'
import { canGoBackInApp } from '../back'
import { Boundary, Title } from '../components/Boundary'
import { ConfirmButton } from '../components/ConfirmButton'
import { Icon } from '../components/Icon'
import { DishName, ReferenceLink } from '../components/LinkBadge'
import { NOTE } from '../components/looks'
import { LogCooks, LogReactions } from '../components/LogReactions'
import { LogPhotoActions, PhotoThumb } from '../components/Photo'
import { PlanRow } from '../components/PlanRow'
import { PickDaySheet } from '../components/PickDaySheet'
import { MyReactionSheet } from '../components/ReactionSheet'
import { CookCount, TagChip } from '../components/Tags'
import type { LogEntry } from '~/worker/queries'

export function DishPage() {
  const params = useParams<{ id: string }>()
  const data = createMemo(() => getDish(params.id))
  const today = todayInJapan()
  const dish = () => data().dish
  const tags = createMemo(() => getTags())
  const me = createMemo(() => getMe())

  const [planning, setPlanning] = createSignal(false)
  const [reactingTo, setReactingTo] = createSignal<LogEntry | null>(null)

  const removeLog = (logId: string) =>
    send(() => client.api.logs[':id'].$delete({ param: { id: logId } }))

  return (
    <main class="px-4 pt-4">
      <Boundary>
        <Title text={dishLabel(dish().name)} />
        <div class="mb-1 flex items-center justify-between">
          <a
            href="/dishes"
            class="flex min-h-11 items-center gap-0.5 pr-3 text-sm text-stone-500"
            onClick={(e) => {
              if (!canGoBackInApp()) return
              e.preventDefault()
              history.back()
            }}
          >
            <Icon name="chevronLeft" class="size-4" />
            戻る
          </a>
          <a
            href={`/dishes/${encodeURIComponent(dish().id)}/edit`}
            class="flex min-h-11 items-center pl-3 text-sm font-semibold text-brand-600"
          >
            編集
          </a>
        </div>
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
          <DishName name={dish().name} url={null} />
        </h1>
        <Show when={dish().tagIds.length > 0}>
          <div class="-mt-2 mb-3 flex flex-wrap gap-1" data-course-tags>
            <For keyed={(t) => t.id} each={tags().tags.filter((t) => dish().tagIds.includes(t.id))}>
              {(tag) => <TagChip tag={tag()} />}
            </For>
          </div>
        </Show>

        <Show when={dish().referenceUrl}>
          {(url) => (
            <div class="mb-4">
              <ReferenceLink url={url()} />
            </div>
          )}
        </Show>

        <Show when={lacksRecipe(dish())}>
          <section class={[NOTE, 'mb-4 flex items-center justify-between gap-2 py-1 pr-1']} data-no-recipe>
            <p>{NO_RECIPE}の料理です</p>
            <a
              href={`/dishes/${encodeURIComponent(dish().id)}/edit`}
              class="flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 font-black underline active:bg-ink/10"
            >
              レシピを入れる
            </a>
          </section>
        </Show>

        <section class="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-stone-200 bg-white p-3 text-center">
          <div>
            <p class="text-xs text-stone-500">作った回数</p>
            <p class="text-lg font-semibold">
              <CookCount count={dish().count} />
            </p>
          </div>
          <div>
            <p class="text-xs text-stone-500">最後</p>
            <p class="text-sm font-semibold">
              {dish().lastCookedOn ? agoLabel(dish().lastCookedOn!, today) : '未記録'}
            </p>
          </div>
          <Show when={dish().reactions.length > 0}>
            <div class="col-span-2 flex flex-wrap justify-center gap-1 border-t border-stone-100 pt-2" data-dish-reactions>
              <For keyed={(t) => t.id} each={tags().tags.filter((t) => dish().reactions.some((r) => r.tagId === t.id))}>
                {(tag) => <TagChip tag={tag()} count={dish().reactions.find((r) => r.tagId === tag().id)?.count} />}
              </For>
            </div>
          </Show>
        </section>

        <section class="mb-4">
          <div class="mb-1.5 flex items-center justify-between">
            <h2 class="text-sm font-semibold text-stone-600">この料理の予定</h2>
            <button
              type="button"
              class="flex min-h-11 items-center gap-1 pl-3 text-sm font-semibold text-brand-600"
              onClick={() => setPlanning(true)}
            >
              <Icon name="plus" class="size-4" />
              献立に追加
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
            <h2 class="mb-1.5 text-sm font-semibold text-stone-600">作り方</h2>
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
                      <LogReactions log={log()} members={me().members} tags={tags().tags} />
                      <LogCooks cooks={log().cooks} members={me().members} />
                      <button
                        type="button"
                        class="-ml-3 min-h-11 rounded-lg px-3 text-sm font-semibold text-brand-600 active:bg-brand-50"
                        onClick={() => setReactingTo(log())}
                      >
                        自分の反応
                      </button>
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
        <Show when={reactingTo()}>
          {(log) => (
            <MyReactionSheet
              log={log()}
              title={`${formatDay(log().cookedOn)} ${dishLabel(dish().name)}`}
              onClose={() => setReactingTo(null)}
            />
          )}
        </Show>
        <Show when={planning()}>
          <PickDaySheet dishId={dish().id} dishName={dish().name} onClose={() => setPlanning(false)} />
        </Show>
      </Boundary>
    </main>
  )
}
