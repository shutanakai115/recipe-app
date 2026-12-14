import { Link, createFileRoute } from '@tanstack/solid-router'
import { For, Show, createMemo } from 'solid-js'
import { LogRatings } from '~/components/LogRatings'
import { getDays } from '~/fns/logs'
import { agoLabel, formatDay, todayInJapan } from '~/lib/dates'
import type { LogEntry } from '~/server/queries'

export const Route = createFileRoute('/_app/days')({
  loader: () => getDays(),
  head: () => ({ meta: [{ title: '日別 | じすいログ' }] }),
  component: DaysPage,
})

function groupByDay(logs: LogEntry[]) {
  const days: { date: string; logs: LogEntry[] }[] = []
  for (const log of logs) {
    const last = days.at(-1)
    if (last?.date === log.cookedOn) last.logs.push(log)
    else days.push({ date: log.cookedOn, logs: [log] })
  }
  return days
}

function DaysPage() {
  const data = Route.useLoaderData()
  const today = todayInJapan()
  const days = createMemo(() => groupByDay(data().logs))

  return (
    <main class="px-4 pt-4">
      <h1 class="mb-4 text-xl font-bold">日別</h1>
      <Show
        when={days().length > 0}
        fallback={<p class="py-10 text-center text-sm text-stone-400">まだ記録がありません</p>}
      >
        <ol class="flex flex-col gap-4">
          <For each={days()}>
            {(day) => (
              <li>
                <div class="mb-1 flex items-baseline justify-between">
                  <h2 class="font-semibold">
                    {formatDay(day.date)}
                    <span class="ml-2 text-xs font-normal text-stone-500">
                      {agoLabel(day.date, today)}
                    </span>
                  </h2>
                  <Link
                    to="/record"
                    search={{ date: day.date }}
                    class="-my-2 py-2 pl-3 text-xs font-semibold text-brand-600"
                  >
                    ＋ この日に足す
                  </Link>
                </div>
                <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
                  <For each={day.logs}>
                    {(log) => (
                      <li class="px-3 py-2.5">
                        <Link
                          to="/dishes/$id"
                          params={{ id: log.dishId }}
                          class="font-medium text-stone-900"
                        >
                          {log.dishName}
                        </Link>
                        <LogRatings ratings={log.ratings} members={data().members} />
                        <Show when={log.comment}>
                          <p class="mt-0.5 text-sm text-stone-500">{log.comment}</p>
                        </Show>
                      </li>
                    )}
                  </For>
                </ul>
              </li>
            )}
          </For>
        </ol>
      </Show>
    </main>
  )
}
