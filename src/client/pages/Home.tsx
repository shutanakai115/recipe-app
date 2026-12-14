import { useSearchParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { type CalendarView, monthOf, parseHomeSearch, shiftMonth } from '~/lib/calendar'
import { dishLabel } from '~/lib/dishes'
import { addDays, agoLabel, formatDay, localToday } from '~/lib/dates'
import type { LogEntry, Member, PlanEntry } from '~/worker/queries'
import { getDays } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { Calendar } from '../components/Calendar'
import { DishName, ReferenceLink, dishInitial } from '../components/LinkBadge'
import { LogCooks, LogRatings } from '../components/LogRatings'
import { LogPhotoActions, PhotoThumb } from '../components/Photo'
import { PlaceDishSheet } from '../components/PlaceDishSheet'
import { PlanActions } from '../components/PlanRow'
import { vtName } from '../motion'

const dayTitle = (day: string, today: string) => {
  if (day === today) return '今日'
  if (day === addDays(today, 1)) return '明日'
  return day < today ? agoLabel(day, today) : formatDay(day)
}

// トップ(予定)。上にその日の献立カード(料理ごとに1枚、最後に「＋ 献立に追加」)、下に週・月のカレンダー。
// 日を押すと上のカードがその日に替わる。今日から先の空の日を押したときは、そのまま献立に追加するシートを出す。初めは今日・週の表示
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
      <div class="mb-3 flex items-center justify-between gap-2">
        <h1 class="min-w-0 truncate text-xl font-bold">
          {dayTitle(day(), today)}
          <Show when={dayTitle(day(), today) !== formatDay(day())}>
            <span class="ml-2 text-sm font-normal text-stone-500">{formatDay(day())}</span>
          </Show>
        </h1>
        <div class="flex shrink-0 items-center">
          <Show when={day() !== today}>
            <button
              type="button"
              class="flex min-h-11 items-center px-3 text-sm font-semibold text-brand-600"
              onClick={() => select(today)}
            >
              今日へ
            </button>
          </Show>
          <a
            href="/settings"
            aria-label="設定"
            class="-mr-2 flex size-11 items-center justify-center rounded-lg text-xl text-stone-500 active:bg-stone-100"
          >
            ⚙
          </a>
        </div>
      </div>

      <Boundary>
        <DayCards day={day()} today={today} onPlace={() => setPlacing(true)} />
      </Boundary>

      <div class="mt-6">
        <Calendar day={day()} today={today} view={view()} onSelect={tapDay} onView={setView} onFlip={flip} />
      </div>

      <a
        href="/shopping/new"
        class="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white font-semibold text-stone-700 active:bg-stone-50"
      >
        <span aria-hidden="true">✓</span>
        買い物リストを作る
      </a>
      <Show when={placing()}>
        <PlaceDishSheet date={day()} onClose={() => setPlacing(false)} />
      </Show>
    </main>
  )
}

// その日の献立。料理ごとに1枚のカードを縦に並べ、最後に「＋ 献立に追加」
function DayCards(props: { day: string; today: string; onPlace: () => void }) {
  const data = createMemo(() => getDays(monthOf(props.day)))
  const plans = () => data().plans.filter((p) => p.plannedOn === props.day)
  const logs = () => data().logs.filter((l) => l.cookedOn === props.day)

  return (
    <section aria-label={`${formatDay(props.day)}の献立`} data-day-cards={props.day} class="flex flex-col gap-3">
      <For keyed={(item) => item.id} each={plans()}>
        {(plan) => <PlanCard plan={plan()} past={props.day < props.today} />}
      </For>
      <For keyed={(item) => item.id} each={logs()}>
        {(log) => <LogCard log={log()} members={data().members} />}
      </For>
      <button
        type="button"
        class="flex min-h-14 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-500 bg-white px-4 py-3 font-semibold text-brand-600 active:bg-brand-50"
        onClick={() => props.onPlace()}
      >
        ＋ 献立に追加
        <Show when={plans().length === 0 && logs().length === 0}>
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

// まだ作っていない予定のカード。過ぎた日のものは「作らなかった」と出し、そのまま記録もできる
function PlanCard(props: { plan: PlanEntry; past: boolean }) {
  return (
    <article
      class="rounded-2xl border border-dashed border-stone-300 bg-white p-3"
      data-plan-id={props.plan.id}
      data-planned-on={props.plan.plannedOn}
      style={{ 'view-transition-name': vtName('plan', props.plan.id) }}
    >
      <div class="mb-2 flex items-start gap-3">
        <DishThumb photoKey={props.plan.photoKey} name={props.plan.dishName} url={props.plan.referenceUrl} />
        <div class="min-w-0 flex-1">
          <p class="text-xs text-stone-500">{props.past ? 'まだ記録していない予定' : '予定'}</p>
          <a
            href={`/dishes/${encodeURIComponent(props.plan.dishId)}`}
            class="block text-xl font-bold break-words text-stone-900"
          >
            {/* リンクのバッジは下の「レシピを開く」に出る */}
            <DishName name={props.plan.dishName} url={null} />
          </a>
          <Show when={props.plan.note}>
            <p class="text-sm text-stone-500">{props.plan.note}</p>
          </Show>
          <Show when={props.plan.referenceUrl}>
            {(url) => (
              <div class="mt-1">
                <ReferenceLink url={url()} />
              </div>
            )}
          </Show>
        </div>
      </div>
      <PlanActions plan={props.plan} variant="card" />
    </article>
  )
}

// 作った記録のカード
function LogCard(props: { log: LogEntry; members: Member[] }) {
  return (
    <article class="rounded-2xl border border-stone-200 bg-white p-3" data-log-id={props.log.id}>
      <div class="flex items-start gap-3">
        <DishThumb photoKey={props.log.photoKey} name={props.log.dishName} url={props.log.referenceUrl} />
        <div class="min-w-0 flex-1">
          <p class="text-xs font-semibold text-emerald-700">作った ✓</p>
          <a
            href={`/dishes/${encodeURIComponent(props.log.dishId)}`}
            class="block text-xl font-bold break-words text-stone-900"
          >
            <DishName name={props.log.dishName} url={props.log.referenceUrl} />
          </a>
          <LogRatings ratings={props.log.ratings} members={props.members} />
          <LogCooks cooks={props.log.cooks} members={props.members} />
          <Show when={props.log.comment}>
            <p class="mt-0.5 text-sm text-stone-500">{props.log.comment}</p>
          </Show>
          <LogPhotoActions logId={props.log.id} photoKey={props.log.photoKey} />
        </div>
      </div>
    </article>
  )
}
