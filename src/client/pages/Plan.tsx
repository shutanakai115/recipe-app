import { For, Show, createMemo, createSignal } from 'solid-js'
import { addDays, formatDay, localToday } from '~/lib/dates'
import { planDays } from '~/lib/plans'
import type { PlanEntry } from '~/worker/queries'
import { getPlans } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { PlanRow } from '../components/PlanRow'
import { PlanSheet } from '../components/PlanSheet'

// 過ぎても作らなかった予定は、2週間前までさかのぼって上に出す
const PAST_DAYS = 14

// 献立とカレンダーの切り替え。献立のタブの中の2つの見え方
export function PlanViewSwitch(props: { current: 'plan' | 'days' }) {
  const item = (key: 'plan' | 'days', href: string, label: string) => (
    <a
      href={href}
      aria-current={props.current === key ? 'page' : undefined}
      class={[
        'flex min-h-10 items-center justify-center rounded-lg',
        props.current === key ? 'bg-white font-semibold shadow-sm' : 'text-stone-600',
      ]}
    >
      {label}
    </a>
  )
  return (
    <nav aria-label="献立の見え方" class="mb-3 grid grid-cols-2 rounded-xl bg-stone-200 p-1 text-sm">
      {item('plan', '/plan', '2週間')}
      {item('days', '/days', 'カレンダー')}
    </nav>
  )
}

export function PlanPage() {
  const today = localToday()
  const days = planDays(today)
  const data = createMemo(() => getPlans(addDays(today, -PAST_DAYS), days.at(-1)!))
  const byDay = createMemo(() => {
    const map = new Map<string, PlanEntry[]>()
    for (const plan of data().plans) map.set(plan.plannedOn, [...(map.get(plan.plannedOn) ?? []), plan])
    return map
  })
  const missed = () => data().plans.filter((p) => p.plannedOn < today && p.cookLogId === null)
  const [sheetDate, setSheetDate] = createSignal<string | null>(null)

  const dayLabel = (d: string) =>
    d === today ? `今日 ${formatDay(d)}` : d === addDays(today, 1) ? `明日 ${formatDay(d)}` : formatDay(d)

  return (
    <main class="px-4 pt-4">
      <Title text="献立" />
      <h1 class="mb-3 text-xl font-bold">献立</h1>
      <PlanViewSwitch current="plan" />
      <Boundary>
        <Show when={missed().length > 0}>
          <section class="mb-5">
            <h2 class="mb-1.5 text-sm font-semibold text-stone-600">作らなかった予定</h2>
            <ul class="divide-y divide-stone-200 rounded-xl border border-dashed border-stone-300 bg-white">
              <For keyed={(item) => item.id} each={missed()}>
                {(plan) => <PlanRow plan={plan()} showDate={formatDay(plan().plannedOn)} past />}
              </For>
            </ul>
          </section>
        </Show>

        <ol class="flex flex-col gap-4">
          <For each={days}>
            {(day) => (
              <li data-plan-day={day}>
                <div class="mb-1 flex items-center justify-between">
                  <h2 class={['text-sm font-semibold', day === today ? 'text-brand-700' : 'text-stone-600']}>
                    {dayLabel(day)}
                  </h2>
                  <button
                    type="button"
                    class="flex min-h-11 items-center pl-3 text-sm font-semibold text-brand-600"
                    onClick={() => setSheetDate(day)}
                  >
                    ＋ 料理を置く
                  </button>
                </div>
                <Show
                  when={(byDay().get(day) ?? []).length > 0}
                  fallback={<p class="rounded-xl border border-dashed border-stone-200 px-3 py-2 text-sm text-stone-400">まだありません</p>}
                >
                  <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
                    <For keyed={(item) => item.id} each={byDay().get(day) ?? []}>
                      {(plan) => <PlanRow plan={plan()} />}
                    </For>
                  </ul>
                </Show>
              </li>
            )}
          </For>
        </ol>
      </Boundary>
      <Show when={sheetDate()}>
        {(date) => <PlanSheet date={date()} onClose={() => setSheetDate(null)} />}
      </Show>
    </main>
  )
}
