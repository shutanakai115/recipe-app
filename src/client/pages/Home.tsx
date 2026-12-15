import { useSearchParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { type CalendarView, monthOf, parseHomeSearch, shiftMonth } from '~/lib/calendar'
import { addDays, agoLabel, formatDay, localToday } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import type { Tag } from '~/lib/tags'
import type { LogEntry, Member, PlanEntry } from '~/worker/queries'
import { client, errorMessage, getDays, getMe, getPlansToAsk, getTags, send, showNotice } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { Calendar } from '../components/Calendar'
import { Icon } from '../components/Icon'
import { DishName, dishInitial } from '../components/LinkBadge'
import { LogCooks, LogReactions } from '../components/LogReactions'
import { LogPhotoActions, PhotoThumb } from '../components/Photo'
import { PlaceDishSheet } from '../components/PlaceDishSheet'
import { PlanActions } from '../components/PlanRow'
import { MyReactionSheet } from '../components/ReactionSheet'
import { RecipeSheet } from '../components/RecipeSheet'
import { vtName } from '../motion'

const dayTitle = (day: string, today: string) => {
  if (day === today) return '今日'
  if (day === addDays(today, 1)) return '明日'
  return day < today ? agoLabel(day, today) : formatDay(day)
}

// トップ(予定)。上に週・月のカレンダー、その下に選んだ日の見出しと献立カード(料理ごとに1枚、時間ごとにまとめ、最後に「献立に追加」)。
// 今日を開いたときは、前の日までの状態の付いていない予定を、献立カードの上で「昨日の〇〇はどうだった？」と聞く。
// 日を押すと下のカードがその日に替わる。今日から先の空の日を押したときは、そのまま献立に追加するシートを出す。初めは今日・週の表示
export function HomePage() {
  const [params, setParams] = useSearchParams()
  const today = localToday()
  const search = createMemo(() => parseHomeSearch({ day: params.day, view: params.view }, today))
  const day = () => search().day
  const view = () => search().view

  const [placing, setPlacing] = createSignal(false)

  const select = (next: string) =>
    setParams({ day: next === today ? undefined : next }, { replace: true, scroll: false })
  const tapDay = (next: string, empty: boolean) => {
    select(next)
    if (empty && next >= today) setPlacing(true)
  }
  const setView = (next: CalendarView) =>
    setParams({ view: next === 'week' ? undefined : next }, { replace: true, scroll: false })
  const flip = (dir: -1 | 1) => select(view() === 'week' ? addDays(day(), dir * 7) : shiftMonth(day(), dir, today))

  return (
    <main class="px-4 pt-4">
      <Title text="予定" />
      <div class="mb-4">
        <Calendar day={day()} today={today} view={view()} onSelect={tapDay} onView={setView} onFlip={flip} />
      </div>
      <div class="mb-3 flex items-center justify-between gap-2">
        <h1 class="min-w-0 truncate text-xl font-bold">
          {dayTitle(day(), today)}
          <Show when={dayTitle(day(), today) !== formatDay(day())}>
            <span class="ml-2 text-sm font-normal text-stone-500">{formatDay(day())}</span>
          </Show>
        </h1>
        <Show when={day() !== today}>
          <button
            type="button"
            class="flex min-h-11 shrink-0 items-center px-3 text-sm font-semibold text-brand-600"
            onClick={() => select(today)}
          >
            今日へ
          </button>
        </Show>
      </div>

      <Show when={day() === today}>
        <Boundary>
          <AskCards today={today} />
        </Boundary>
      </Show>

      <Boundary>
        <DayCards day={day()} today={today} onPlace={() => setPlacing(true)} />
      </Boundary>


      <Show when={placing()}>
        <PlaceDishSheet date={day()} onClose={() => setPlacing(false)} />
      </Show>
    </main>
  )
}

// 前の日までの、状態の付いていない予定。今日の献立カードの上で、1件ずつ聞く
function AskCards(props: { today: string }) {
  const data = createMemo(() => getPlansToAsk(props.today))
  return (
    <Show when={data().plans.length > 0}>
      <section class="mb-4 flex flex-col gap-3" aria-label="前の日の予定" data-ask>
        <For keyed={(p) => p.id} each={data().plans}>
          {(plan) => (
            <article
              class="rounded-2xl border border-amber-300 bg-amber-50 p-3"
              data-plan-id={plan().id}
              data-planned-on={plan().plannedOn}
              data-ask-plan
            >
              <p class="mb-2 font-semibold text-stone-800">
                {agoLabel(plan().plannedOn, props.today)}の{dishLabel(plan().dishName)}はどうだった？
              </p>
              <PlanActions plan={plan()} variant="card" editable={false} />
            </article>
          )}
        </For>
      </section>
    </Show>
  )
}

type DayItem = { kind: 'plan'; plan: PlanEntry } | { kind: 'log'; log: LogEntry }
const planOf = (item: DayItem) => (item.kind === 'plan' ? item.plan : null)
const logOf = (item: DayItem) => (item.kind === 'log' ? item.log : null)

// その日の献立。時間(朝食・昼食・夕食・夜食…)ごとにまとめ、料理ごとに1枚のカードを縦に並べ、最後に「献立に追加」
function DayCards(props: { day: string; today: string; onPlace: () => void }) {
  const data = createMemo(() => getDays(monthOf(props.day)))
  const tags = createMemo(() => getTags())
  const meals = () => tags().tags.filter((t) => t.kind === 'meal')
  const items = (): (DayItem & { mealTagId: string | null })[] => [
    ...data()
      .plans.filter((p) => p.plannedOn === props.day)
      .sort((a, b) => Number(a.outcome !== null) - Number(b.outcome !== null))
      .map((plan) => ({ kind: 'plan' as const, plan, mealTagId: plan.mealTagId })),
    ...data()
      .logs.filter((l) => l.cookedOn === props.day)
      .map((log) => ({ kind: 'log' as const, log, mealTagId: log.mealTagId })),
  ]
  // 時間のタグの順(足した順)、時間の無いものは最後
  const groups = createMemo(() => {
    const known = new Set(meals().map((m) => m.id))
    const all: { key: string; label: string; items: DayItem[] }[] = [
      ...meals().map((m) => ({ key: m.id, label: m.name, items: items().filter((i) => i.mealTagId === m.id) })),
      { key: '', label: '時間なし', items: items().filter((i) => !i.mealTagId || !known.has(i.mealTagId)) },
    ]
    return all.filter((g) => g.items.length > 0)
  })

  return (
    <section aria-label={`${formatDay(props.day)}の献立`} data-day-cards={props.day} class="flex flex-col gap-3">
      <For keyed={(g) => g.key} each={groups()}>
        {(group) => (
          <section class="flex flex-col gap-2" aria-label={group().label} data-meal-group={group().label}>
            <h2 class="flex items-center gap-1 text-sm font-semibold text-stone-600">
              <Icon name="clock" class="size-4 text-stone-400" />
              {group().label}
            </h2>
            <For keyed={(item) => (item.kind === 'plan' ? item.plan.id : item.log.id)} each={group().items}>
              {(item) => (
                <Show
                  when={planOf(item())}
                  fallback={
                    <Show when={logOf(item())}>
                      {(log) => <LogCard log={log()} members={data().members} tags={tags().tags} />}
                    </Show>
                  }
                >
                  {(plan) => (
                    <Show when={plan().outcome !== null} fallback={<PlanCard plan={plan()} past={props.day < props.today} />}>
                      <ClosedPlanCard plan={plan()} />
                    </Show>
                  )}
                </Show>
              )}
            </For>
          </section>
        )}
      </For>
      <button
        type="button"
        class="flex min-h-14 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-500 bg-white px-4 py-3 font-semibold text-brand-600 active:bg-brand-50"
        onClick={() => props.onPlace()}
      >
        <span class="flex items-center gap-1">
          <Icon name="plus" class="size-5" />
          献立に追加
        </span>
        <Show when={items().length === 0}>
          <span class="text-xs font-normal text-stone-500">この日の予定はまだありません</span>
        </Show>
      </button>
    </section>
  )
}

function DishThumb(props: { photoKey: string | null; name: string; url: string | null }) {
  return (
    <Show
      when={props.photoKey}
      fallback={
        <span
          aria-hidden="true"
          class="flex size-16 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-xl font-semibold text-brand-700"
        >
          {dishInitial(props.name, props.url)}
        </span>
      }
    >
      {(key) => <PhotoThumb photoKey={key()} alt={dishLabel(props.name)} class="size-16 rounded-xl" />}
    </Show>
  )
}

// 状態の決まっていない予定のカード
// 押すと、下からレシピのシートが出る
function PlanCard(props: { plan: PlanEntry; past: boolean }) {
  const [reading, setReading] = createSignal(false)
  return (
    <article
      class="rounded-2xl border border-dashed border-stone-300 bg-white p-3"
      data-plan-id={props.plan.id}
      data-planned-on={props.plan.plannedOn}
      style={{ 'view-transition-name': vtName('plan', props.plan.id) }}
    >
      <button
        type="button"
        class="mb-2 flex w-full items-start gap-3 text-left"
        aria-label={`${dishLabel(props.plan.dishName)}のレシピを見る`}
        onClick={() => setReading(true)}
        data-open-recipe
      >
        <DishThumb photoKey={props.plan.photoKey} name={props.plan.dishName} url={props.plan.referenceUrl} />
        <span class="min-w-0 flex-1">
          <span class="block text-xs text-stone-500">{props.past ? 'まだ状態が付いていない予定' : '予定'}</span>
          <span class="block text-xl font-bold break-words text-stone-900">
            <DishName name={props.plan.dishName} url={props.plan.referenceUrl} />
          </span>
          <span class="block text-sm text-stone-500">{props.plan.servings}人分</span>
          <Show when={props.plan.note}>
            <span class="block text-sm text-stone-500">{props.plan.note}</span>
          </Show>
        </span>
        <Icon name="chevronRight" class="size-5 shrink-0 self-center text-stone-400" />
      </button>
      <PlanActions plan={props.plan} variant="card" />
      <Show when={reading()}>
        <RecipeSheet
          dishId={props.plan.dishId}
          dishName={props.plan.dishName}
          servings={props.plan.servings}
          onClose={() => setReading(false)}
        />
      </Show>
    </article>
  )
}

// 「作らなかった」「別の料理を作った(記録しなかった)」予定。取り消すと、状態の決まっていない予定に戻る
function ClosedPlanCard(props: { plan: PlanEntry }) {
  const [busy, setBusy] = createSignal(false)
  const undo = async () => {
    if (busy()) return
    setBusy(true)
    try {
      await send(() => client.api.plans[':id'].outcome.$post({ param: { id: props.plan.id }, json: { outcome: null } }))
    } catch (e) {
      showNotice(errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <article
      class="flex items-center gap-3 rounded-2xl border border-stone-200 bg-stone-100/70 px-3 py-2"
      data-plan-id={props.plan.id}
      data-planned-on={props.plan.plannedOn}
      data-outcome={props.plan.outcome}
    >
      <div class="min-w-0 flex-1">
        <p class="text-xs text-stone-500">
          {props.plan.outcome === 'skipped' ? '作らなかった' : '別の料理を作った(記録なし)'}
        </p>
        <p class="truncate text-stone-500 line-through">
          <DishName name={props.plan.dishName} url={props.plan.referenceUrl} />
        </p>
      </div>
      <button
        type="button"
        disabled={busy()}
        class="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-3 text-sm text-stone-600 active:bg-stone-200"
        onClick={() => void undo()}
      >
        <Icon name="undo" class="size-4" />
        取り消す
      </button>
    </article>
  )
}

// 作った記録のカード。反応とコメントは一人ずつ出し、この端末の人の分はここから付け直す
function LogCard(props: { log: LogEntry; members: Member[]; tags: Tag[] }) {
  const me = createMemo(() => getMe())
  const [reacting, setReacting] = createSignal(false)
  const mine = () =>
    props.log.reactions.some((r) => r.memberId === me().session.memberId) ||
    props.log.comments.some((c) => c.memberId === me().session.memberId)
  return (
    <article class="rounded-2xl border border-stone-200 bg-white p-3" data-log-id={props.log.id}>
      <div class="flex items-start gap-3">
        <DishThumb photoKey={props.log.photoKey} name={props.log.dishName} url={props.log.referenceUrl} />
        <div class="min-w-0 flex-1">
          <p class="flex items-center gap-1 text-xs font-semibold text-emerald-700">
            作った
            <Icon name="check" class="size-3.5" />
          </p>
          <a
            href={`/dishes/${encodeURIComponent(props.log.dishId)}`}
            class="block text-xl font-bold break-words text-stone-900"
          >
            <DishName name={props.log.dishName} url={props.log.referenceUrl} />
          </a>
          <LogReactions log={props.log} members={props.members} tags={props.tags} />
          <LogCooks cooks={props.log.cooks} members={props.members} />
          <div class="-ml-3 flex flex-wrap items-center">
            <button
              type="button"
              class="min-h-11 rounded-lg px-3 text-sm font-semibold text-brand-600 active:bg-brand-50"
              onClick={() => setReacting(true)}
              data-my-reaction
            >
              {mine() ? '自分の反応を直す' : '自分の反応を付ける'}
            </button>
          </div>
          <LogPhotoActions logId={props.log.id} photoKey={props.log.photoKey} />
        </div>
      </div>
      <Show when={reacting()}>
        <MyReactionSheet
          log={props.log}
          title={`${formatDay(props.log.cookedOn)} ${dishLabel(props.log.dishName)}`}
          onClose={() => setReacting(false)}
        />
      </Show>
    </article>
  )
}
