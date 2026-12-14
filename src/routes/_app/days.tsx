import { Link, createFileRoute } from '@tanstack/solid-router'
import { For, Show, createMemo } from 'solid-js'
import { LogRatings } from '~/components/LogRatings'
import { PhotoThumb } from '~/components/Photo'
import { getMonthLogs } from '~/fns/logs'
import { type DaysSearch, addMonths, formatMonth, monthGrid, monthOf, parseDaysSearch } from '~/lib/calendar'
import { agoLabel, formatDay, todayInJapan } from '~/lib/dates'
import { photoUrl } from '~/lib/photos'
import type { LogEntry } from '~/server/queries'

export const Route = createFileRoute('/_app/days')({
  validateSearch: (search: Record<string, unknown>): DaysSearch => parseDaysSearch(search),
  // 月の指定が無ければ今月。SSR とブラウザで同じ月になるよう日本時間で決める
  loaderDeps: ({ search }) => ({ month: search.month ?? monthOf(todayInJapan()) }),
  loader: ({ deps }) => getMonthLogs({ data: deps }),
  head: () => ({ meta: [{ title: '日別 | じすいログ' }] }),
  component: DaysPage,
})

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

function groupByDay(logs: LogEntry[]) {
  const byDay = new Map<string, LogEntry[]>()
  for (const log of logs) {
    const list = byDay.get(log.cookedOn) ?? []
    list.push(log)
    byDay.set(log.cookedOn, list)
  }
  return byDay
}

function DaysPage() {
  const search = Route.useSearch()
  const data = Route.useLoaderData()
  const today = todayInJapan()
  const month = () => data().month
  const byDay = createMemo(() => groupByDay(data().logs))
  const weeks = createMemo(() => monthGrid(month()))
  const selectedLogs = () => (search().day ? (byDay().get(search().day!) ?? []) : [])

  return (
    <main class="px-4 pt-4">
      <div class="mb-3 flex items-center justify-between">
        <Link
          to="/days"
          search={{ month: addMonths(month(), -1) }}
          aria-label="前の月"
          class="-ml-2 rounded-lg px-3 py-2 text-lg text-stone-600 active:bg-stone-100"
        >
          ‹
        </Link>
        <div class="flex items-baseline gap-2">
          <h1 class="text-xl font-bold">{formatMonth(month())}</h1>
          <Show when={month() !== monthOf(today)}>
            <Link to="/days" search={{}} class="text-xs font-semibold text-brand-600">
              今月
            </Link>
          </Show>
        </div>
        <Link
          to="/days"
          search={{ month: addMonths(month(), 1) }}
          aria-label="次の月"
          class="-mr-2 rounded-lg px-3 py-2 text-lg text-stone-600 active:bg-stone-100"
        >
          ›
        </Link>
      </div>

      <div class="grid grid-cols-7 gap-1 text-center text-xs" role="grid" aria-label={formatMonth(month())}>
        <For each={WEEKDAYS}>
          {(w, i) => (
            <div
              role="columnheader"
              class={['pb-1 font-medium', i() === 0 ? 'text-red-500' : i() === 6 ? 'text-sky-600' : 'text-stone-500']}
            >
              {w}
            </div>
          )}
        </For>
        <For each={weeks().flat()}>
          {(date) => (
            <Show when={date} fallback={<div aria-hidden="true" />}>
              {(d) => <DayCell date={d()} logs={byDay().get(d()) ?? []} today={today} selected={search().day === d()} />}
            </Show>
          )}
        </For>
      </div>

      <Show
        when={search().day}
        fallback={
          <p class="mt-6 text-center text-sm text-stone-400">
            {data().logs.length > 0 ? '日をタップすると、その日の記録が出ます' : 'この月の記録はまだありません'}
          </p>
        }
      >
        {(day) => (
          <section class="mt-5" data-selected-day={day()}>
            <div class="mb-1 flex items-baseline justify-between">
              <h2 class="font-semibold">
                {formatDay(day())}
                <span class="ml-2 text-xs font-normal text-stone-500">{agoLabel(day(), today)}</span>
              </h2>
              <Link
                to="/record"
                search={{ date: day() }}
                class="-my-2 py-2 pl-3 text-xs font-semibold text-brand-600"
              >
                ＋ この日に足す
              </Link>
            </div>
            <Show
              when={selectedLogs().length > 0}
              fallback={<p class="py-4 text-sm text-stone-400">この日の記録はありません</p>}
            >
              <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
                <For each={selectedLogs()}>
                  {(log) => (
                    <li class="flex items-start gap-3 px-3 py-2.5">
                      <Show when={log.photoKey}>
                        {(key) => <PhotoThumb photoKey={key()} alt={log.dishName} />}
                      </Show>
                      <div class="min-w-0 flex-1">
                        <Link to="/dishes/$id" params={{ id: log.dishId }} class="font-medium text-stone-900">
                          {log.dishName}
                        </Link>
                        <LogRatings ratings={log.ratings} members={data().members} />
                        <Show when={log.comment}>
                          <p class="mt-0.5 text-sm text-stone-500">{log.comment}</p>
                        </Show>
                      </div>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </section>
        )}
      </Show>
    </main>
  )
}

// 写真のある日はその日の写真(複数あれば最初の1枚)、写真が無ければ料理名の頭文字を出す
function DayCell(props: { date: string; logs: LogEntry[]; today: string; selected: boolean }) {
  const photoKey = () => props.logs.find((l) => l.photoKey)?.photoKey ?? null
  const isToday = () => props.date === props.today
  const dayNumber = () => Number(props.date.slice(8))

  return (
    <Link
      to="/days"
      search={{ month: monthOf(props.date), day: props.date }}
      replace
      resetScroll={false}
      role="gridcell"
      aria-label={`${formatDay(props.date)}${props.logs.length > 0 ? ` ${props.logs.length}件` : ''}`}
      aria-current={isToday() ? 'date' : undefined}
      aria-selected={props.selected ? 'true' : 'false'}
      data-day={props.date}
      data-has-photo={photoKey() ? '' : undefined}
      class={[
        'relative flex aspect-square flex-col overflow-hidden rounded-lg border',
        props.selected
          ? 'border-brand-600 ring-2 ring-brand-500'
          : isToday()
            ? 'border-brand-500 bg-brand-50'
            : 'border-stone-200 bg-white',
      ]}
    >
      <Show when={photoKey()}>
        {(key) => (
          <img src={photoUrl(key(), 'thumb')} alt="" loading="lazy" class="absolute inset-0 size-full object-cover" />
        )}
      </Show>
      <span
        class={[
          'relative z-1 m-0.5 self-start rounded px-1 text-[11px] leading-4 tabular-nums',
          isToday() ? 'bg-brand-600 font-bold text-white' : photoKey() ? 'bg-white/85 text-stone-700' : 'text-stone-500',
        ]}
      >
        {dayNumber()}
      </span>
      <Show when={!photoKey() && props.logs.length > 0}>
        <span class="relative flex flex-1 items-center justify-center pb-1 text-sm font-semibold text-brand-700">
          {Array.from(props.logs[0]!.dishName)[0]}
        </span>
      </Show>
      <Show when={props.logs.length > 1}>
        <span class="absolute bottom-0.5 right-0.5 rounded bg-stone-900/60 px-1 text-[10px] leading-4 text-white">
          {props.logs.length}
        </span>
      </Show>
    </Link>
  )
}
