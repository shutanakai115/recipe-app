import { useNavigate, useSearchParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal, untrack } from 'solid-js'
import { addMonths, formatMonth, monthGrid, monthOf } from '~/lib/calendar'
import { addDays, daysBetween, formatDay, isIsoDate, localToday } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { amountLabel } from '~/lib/ingredients'
import { DRAFT_DAYS, draftLines, plansToList } from '~/lib/shopping-draft'
import { client, errorMessage, getDays, getDraft, send } from '../api'
import { Boundary, Title } from '../components/Boundary'

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

// 「買い物リストを作る」。カレンダーで日の範囲を選び(初めは今日から7日)、その範囲のまだ作っていない・まだ足していない
// 予定の材料を人数分に計算し直して合計して並べる。家にある物を外して「足す」
export function MakeListPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const today = localToday()
  const from = () => (isIsoDate(params.from) ? params.from : today)
  const to = () => (isIsoDate(params.to) && params.to >= from() ? params.to : addDays(from(), DRAFT_DAYS - 1))
  const [month, setMonth] = createSignal(untrack(() => monthOf(from())))
  // 1回目に押した日が始まり、2回目に押した日が終わり
  const [pickingEnd, setPickingEnd] = createSignal(false)

  const tap = (day: string) => {
    if (pickingEnd() && day >= from()) {
      setParams({ to: day }, { replace: true, scroll: false })
      setPickingEnd(false)
      return
    }
    setParams({ from: day, to: day }, { replace: true, scroll: false })
    setPickingEnd(true)
  }

  return (
    <main class="px-4 pt-4">
      <Title text="買い物リストを作る" />
      <a href="/shopping" class="flex min-h-11 w-fit items-center pr-3 text-sm text-stone-500">
        ← 買い物
      </a>
      <h1 class="mb-1 mt-1 text-xl font-bold">買い物リストを作る</h1>
      <p class="mb-3 text-sm text-stone-600" data-range>
        {formatDay(from())}〜{formatDay(to())}
        <span class="ml-2 text-stone-500">{daysBetween(from(), to()) + 1}日</span>
      </p>

      <section aria-label="日の範囲" class="rounded-2xl border border-stone-200 bg-white p-2">
        <div class="mb-1 flex items-center justify-between">
          <button
            type="button"
            aria-label="前の月"
            class="flex size-11 items-center justify-center rounded-lg text-lg text-stone-600 active:bg-stone-100"
            onClick={() => setMonth(addMonths(month(), -1))}
          >
            ‹
          </button>
          <h2 class="font-bold">{formatMonth(month())}</h2>
          <button
            type="button"
            aria-label="次の月"
            class="flex size-11 items-center justify-center rounded-lg text-lg text-stone-600 active:bg-stone-100"
            onClick={() => setMonth(addMonths(month(), 1))}
          >
            ›
          </button>
        </div>
        <Boundary>
          <RangeGrid month={month()} from={from()} to={to()} today={today} onTap={tap} />
        </Boundary>
        <p class="px-1 pt-1 text-xs text-stone-500">
          {pickingEnd() ? '終わりの日を押してください' : '始まりの日と終わりの日を順に押すと選び直せます'}
        </p>
      </section>

      <Boundary>
        <DraftLines from={from()} to={to()} onDone={() => navigate('/shopping')} />
      </Boundary>
    </main>
  )
}

function RangeGrid(props: { month: string; from: string; to: string; today: string; onTap: (day: string) => void }) {
  const data = createMemo(() => getDays(props.month))
  // まだ材料を足していない予定のある日に点を出す
  const openDays = createMemo(() => new Set(data().plans.filter((p) => p.listedAt === null).map((p) => p.plannedOn)))
  return (
    <div class="grid grid-cols-7 gap-y-1 text-center text-xs" role="grid" aria-label={formatMonth(props.month)}>
      <For each={WEEKDAYS}>{(w) => <div class="pb-1 font-medium text-stone-500">{w}</div>}</For>
      <For each={monthGrid(props.month).flat()}>
        {(date) => (
          <Show when={date} fallback={<div aria-hidden="true" />}>
            {(d) => {
              const inRange = () => d() >= props.from && d() <= props.to
              const edge = () => d() === props.from || d() === props.to
              return (
                <button
                  type="button"
                  role="gridcell"
                  aria-selected={inRange() ? 'true' : 'false'}
                  aria-label={`${formatDay(d())}${openDays().has(d()) ? ' まだ足していない予定あり' : ''}`}
                  data-range-day={d()}
                  class={[
                    'relative flex min-h-11 flex-col items-center justify-center text-sm tabular-nums',
                    edge()
                      ? 'rounded-lg bg-brand-600 font-bold text-white'
                      : inRange()
                        ? 'bg-brand-50 text-brand-700'
                        : d() === props.today
                          ? 'font-bold text-brand-700'
                          : 'text-stone-700',
                  ]}
                  onClick={() => props.onTap(d())}
                >
                  {Number(d().slice(8))}
                  <Show when={openDays().has(d())}>
                    <span
                      aria-hidden="true"
                      class={['absolute bottom-1 size-1.5 rounded-full', edge() ? 'bg-white' : 'bg-brand-500']}
                    />
                  </Show>
                </button>
              )
            }}
          </Show>
        )}
      </For>
    </div>
  )
}

function DraftLines(props: { from: string; to: string; onDone: () => void }) {
  const data = createMemo(() => getDraft(props.from, props.to))
  const open = createMemo(() => plansToList(data().plans, props.from, props.to))
  const withIngredients = () => open().filter((p) => p.ingredients.length > 0)
  const withoutIngredients = () => open().filter((p) => p.ingredients.length === 0)
  const listedCount = () => data().plans.filter((p) => p.listedAt !== null).length
  const lines = createMemo(() => draftLines(withIngredients()))
  // 外した行(家にある物)。初めは全部チェック
  const [skip, setSkip] = createSignal<string[]>([])
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const chosen = () => lines().filter((l) => !skip().includes(l.key)).length

  const toggle = (key: string) =>
    setSkip((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))

  const submit = async () => {
    if (busy() || withIngredients().length === 0) return
    setBusy(true)
    setError(null)
    try {
      await send(() =>
        client.api.shopping.draft.$post({
          json: { planIds: withIngredients().map((p) => p.id), skip: skip() },
        }),
      )
      props.onDone()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <section class="mt-5 flex flex-col gap-3" aria-label="買う物">
      <Show when={listedCount() > 0}>
        <p class="text-xs text-stone-500" data-listed>
          この範囲の{listedCount()}件の予定は、もう買い物リストに足してあるので除いています
        </p>
      </Show>
      <Show when={withoutIngredients().length > 0}>
        <p class="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          材料が登録されていない料理:{' '}
          <For keyed={(p) => p.id} each={withoutIngredients()}>
            {(p, i) => (
              <>
                {i() > 0 ? '、' : ''}
                <a href={`/dishes/${encodeURIComponent(p().dishId)}/edit`} class="font-semibold underline">
                  {dishLabel(p().dishName)}
                </a>
              </>
            )}
          </For>
        </p>
      </Show>
      <Show
        when={lines().length > 0}
        fallback={<p class="py-6 text-center text-sm text-stone-400">この範囲に、まだ足していない予定の材料はありません</p>}
      >
        <div class="flex items-baseline justify-between">
          <h2 class="text-sm font-semibold text-stone-600">
            {withIngredients().length}件の予定の材料
          </h2>
          <p class="text-xs text-stone-500">家にある物は外す</p>
        </div>
        <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
          <For keyed={(l) => l.key} each={lines()}>
            {(line) => {
              const checked = () => !skip().includes(line().key)
              return (
                <li data-draft-line={line().name}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked() ? 'true' : 'false'}
                    class="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left active:bg-stone-50"
                    onClick={() => toggle(line().key)}
                  >
                    <span
                      aria-hidden="true"
                      class={[
                        'flex size-6 shrink-0 items-center justify-center rounded-md border-2 text-sm font-bold',
                        checked() ? 'border-brand-600 bg-brand-600 text-white' : 'border-stone-300 bg-white',
                      ]}
                    >
                      {checked() ? '✓' : ''}
                    </span>
                    <span class={['min-w-0 flex-1', checked() ? '' : 'text-stone-400 line-through']}>
                      <span class="block break-words">{line().name}</span>
                      <span class="block text-xs text-stone-500 no-underline">
                        {line()
                          .sources.map((s) => `${dishLabel(s.dishName)} ${formatDay(s.plannedOn)}`)
                          .join('・')}
                      </span>
                    </span>
                    <span
                      class={['shrink-0 tabular-nums', checked() ? 'font-semibold text-stone-700' : 'text-stone-400']}
                      data-draft-amount
                    >
                      {amountLabel(line().amount, line().unit)}
                    </span>
                  </button>
                </li>
              )
            }}
          </For>
        </ul>
        <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
        <button
          type="button"
          disabled={busy()}
          class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
          onClick={() => void submit()}
        >
          {busy() ? '足しています…' : `${chosen()}品を買い物リストに足す`}
        </button>
      </Show>
    </section>
  )
}
