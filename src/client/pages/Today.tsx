import { For, Match, Show, Switch, createMemo } from 'solid-js'
import { addDays, formatDay, localToday } from '~/lib/dates'
import { photoUrl } from '~/lib/photos'
import { todayView } from '~/lib/plans'
import type { PlanEntry } from '~/worker/queries'
import { getToday } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { ReferenceLink } from '../components/LinkBadge'
import { LogCooks, LogRatings } from '../components/LogRatings'
import { PhotoThumb } from '../components/Photo'
import { TonightPick } from '../components/TonightPick'

// トップの「今日」。今日の予定があれば大きく、無ければ「今日なに作る？」、今日もう記録していれば今日の記録と明日の予定
export function TodayPage() {
  const today = localToday()
  const tomorrow = addDays(today, 1)
  const data = createMemo(() => getToday(today))
  const view = createMemo(() => todayView(data().plans, data().logs))
  const planned = () => {
    const v = view()
    return v.kind === 'planned' ? v.plans : null
  }
  const leftover = () => {
    const v = view()
    return v.kind === 'cooked' ? v.leftover : []
  }
  const tomorrowPlans = () => data().upcoming.filter((p) => p.plannedOn === tomorrow)
  // 今日の記録のあとに明日の予定を別に出すときは、これからの予定から明日を外す
  const laterPlans = () =>
    view().kind === 'cooked' ? data().upcoming.filter((p) => p.plannedOn !== tomorrow) : data().upcoming

  return (
    <main class="px-4 pt-4">
      <Title text="今日" />
      <div class="mb-3 flex items-baseline justify-between">
        <h1 class="text-xl font-bold">今日</h1>
        <p class="text-sm text-stone-500">{formatDay(today)}</p>
      </div>
      <Boundary>
        <Switch>
          <Match when={planned()}>
            {(plans) => (
              <div class="flex flex-col gap-3">
                <For keyed={(item) => item.id} each={plans()}>
                  {(plan) => <TodayPlanCard plan={plan()} main={plan().id === plans()[0]?.id} />}
                </For>
              </div>
            )}
          </Match>
          <Match when={view().kind === 'free'}>
            <TonightPick candidates={data().candidates} today={today} />
            <a
              href="/dishes?sort=stale"
              class="mt-2 flex min-h-11 items-center text-sm font-semibold text-brand-600"
            >
              一覧から選ぶ →
            </a>
          </Match>
          <Match when={view().kind === 'cooked'}>
            <section>
              <h2 class="mb-1.5 text-sm font-semibold text-stone-600">今日の記録</h2>
              <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
                <For keyed={(item) => item.id} each={data().logs}>
                  {(log) => (
                    <li class="flex items-start gap-3 px-3 py-2.5">
                      <Show when={log().photoKey}>
                        {(key) => <PhotoThumb photoKey={key()} alt={log().dishName} />}
                      </Show>
                      <div class="min-w-0 flex-1">
                        <a
                          href={`/dishes/${encodeURIComponent(log().dishId)}`}
                          class="font-medium text-stone-900"
                        >
                          {log().dishName}
                        </a>
                        <LogRatings ratings={log().ratings} members={data().members} />
                        <LogCooks cooks={log().cooks} members={data().members} />
                      </div>
                    </li>
                  )}
                </For>
              </ul>
              <Show when={leftover().length > 0}>
                <p class="mt-2 text-sm text-stone-500">
                  まだ作っていない今日の予定:{' '}
                  <For keyed={(plan) => plan.id} each={leftover()}>
                    {(plan, i) => (
                      <>
                        {i() > 0 ? '、' : ''}
                        <a
                          href={`/record?plan=${encodeURIComponent(plan().id)}`}
                          class="font-semibold text-brand-600"
                        >
                          {plan().dishName}
                        </a>
                      </>
                    )}
                  </For>
                </p>
              </Show>
            </section>
            <section class="mt-5">
              <h2 class="mb-1.5 text-sm font-semibold text-stone-600">明日の予定</h2>
              <Show
                when={tomorrowPlans().length > 0}
                fallback={
                  <a href="/plan" class="flex min-h-11 items-center text-sm font-semibold text-brand-600">
                    明日の献立を決める →
                  </a>
                }
              >
                <ul class="flex flex-col gap-2">
                  <For keyed={(item) => item.id} each={tomorrowPlans()}>
                    {(plan) => (
                      <li class="rounded-xl border border-dashed border-stone-300 bg-white px-3 py-2.5">
                        <p class="text-lg font-semibold">{plan().dishName}</p>
                        <Show when={plan().note}>
                          <p class="text-sm text-stone-500">{plan().note}</p>
                        </Show>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </section>
          </Match>
        </Switch>

        <Show when={laterPlans().length > 0}>
          <section class="mt-6">
            <div class="mb-1.5 flex items-center justify-between">
              <h2 class="text-sm font-semibold text-stone-600">
                {view().kind === 'cooked' ? 'その先の予定' : 'これからの予定'}
              </h2>
              <a href="/plan" class="flex min-h-11 items-center pl-3 text-xs font-semibold text-brand-600">
                献立 →
              </a>
            </div>
            <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
              <For keyed={(item) => item.id} each={laterPlans()}>
                {(plan) => (
                  <li class="flex items-center gap-3 px-3 py-2">
                    <span class="w-16 shrink-0 text-xs text-stone-500">
                      {plan().plannedOn === tomorrow ? '明日' : formatDay(plan().plannedOn)}
                    </span>
                    <a
                      href={`/dishes/${encodeURIComponent(plan().dishId)}`}
                      class="min-w-0 flex-1 truncate font-medium"
                    >
                      {plan().dishName}
                    </a>
                  </li>
                )}
              </For>
            </ul>
          </section>
        </Show>

        <div class="mt-6 grid grid-cols-2 gap-2">
          <a
            href="/shopping"
            class="flex min-h-14 flex-col justify-center rounded-xl border border-stone-200 bg-white px-3 active:bg-stone-50"
          >
            <span class="text-xs text-stone-500">買い物リスト</span>
            <span class="font-semibold" data-shopping-left>
              {data().shoppingLeft}品
            </span>
          </a>
          <a
            href="/record"
            class="flex min-h-14 items-center justify-center rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700"
          >
            ＋ 記録
          </a>
        </div>
      </Boundary>
    </main>
  )
}

// main は一番上のカード。「今日なに作る？」のカードがここへ移る
function TodayPlanCard(props: { plan: PlanEntry; main: boolean }) {
  return (
    <article
      data-today-plan
      class="overflow-hidden rounded-2xl border border-stone-200 bg-white"
      style={{ 'view-transition-name': props.main ? 'today-main' : undefined }}
    >
      <Show when={props.plan.photoKey}>
        {(key) => (
          <img src={photoUrl(key(), 'full')} alt="" class="aspect-[4/3] max-h-56 w-full object-cover" />
        )}
      </Show>
      <div class="flex flex-col gap-3 p-4">
        <div>
          <p class="text-xs text-stone-500">今日の予定</p>
          <h2 class="text-2xl font-bold break-words">{props.plan.dishName}</h2>
          <Show when={props.plan.note}>
            <p class="text-sm text-stone-500">{props.plan.note}</p>
          </Show>
        </div>
        <a
          href={`/record?plan=${encodeURIComponent(props.plan.id)}`}
          class="flex min-h-12 items-center justify-center rounded-xl bg-brand-600 text-lg font-semibold text-white active:bg-brand-700"
        >
          作った
        </a>
        <Show when={props.plan.referenceUrl}>
          {(url) => (
            <div>
              <ReferenceLink url={url()} />
            </div>
          )}
        </Show>
        <Show when={props.plan.ingredients.length > 0}>
          <ul class="flex flex-wrap gap-1.5">
            <For each={props.plan.ingredients}>
              {(item) => (
                <li class="rounded-full bg-stone-200 px-2.5 py-0.5 text-sm text-stone-700">{item}</li>
              )}
            </For>
          </ul>
        </Show>
        <a href="/plan" class="flex min-h-11 items-center self-start text-sm text-stone-500">
          予定を変える →
        </a>
      </div>
    </article>
  )
}
