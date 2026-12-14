import { useSearchParams } from '@solidjs/router'
import { For, Show, createEffect, createMemo } from 'solid-js'
import { addMonths, formatMonth, monthGrid, monthOf, parseDaysSearch } from '~/lib/calendar'
import { agoLabel, formatDay, todayInJapan } from '~/lib/dates'
import { photoUrl } from '~/lib/photos'
import type { LogEntry, PlanEntry } from '~/worker/queries'
import { getDays } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { LogCooks, LogRatings } from '../components/LogRatings'
import { PhotoThumb } from '../components/Photo'
import { PlanRow } from '../components/PlanRow'
import { EASE_OUT, animate } from '../motion'
import { PlanViewSwitch } from './Plan'

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

function groupByDay<T>(items: T[], dayOf: (item: T) => string) {
  const byDay = new Map<string, T[]>()
  for (const item of items) byDay.set(dayOf(item), [...(byDay.get(dayOf(item)) ?? []), item])
  return byDay
}

const daysHref = (search: { month?: string; day?: string }) => {
  const query = new URLSearchParams(search as Record<string, string>).toString()
  return query ? `/days?${query}` : '/days'
}

// 指を動かしたとみなす距離と、離したときに隣の月へ進む距離(幅に対する割合)・速さ(px/ms)
const DRAG_START_PX = 8
const FLIP_RATIO = 0.22
const FLIP_SPEED = 0.4
// 隣の月より先へ引っぱったぶんは、0.3 倍しか動かさない(端は重く)
const OVERDRAG = 0.3
const REST = 'translateX(-100%)'

export function DaysPage() {
  const [params, setParams] = useSearchParams()
  const search = createMemo(() => parseDaysSearch({ month: params.month, day: params.day }))
  const today = todayInJapan()
  // 月の指定が無ければ今月。日付の基準は日本時間
  const month = createMemo(() => search().month ?? monthOf(today))
  const months = createMemo(() => [addMonths(month(), -1), month(), addMonths(month(), 1)])
  const data = createMemo(() => getDays(month()))
  const logsByDay = createMemo(() => groupByDay(data().logs, (l) => l.cookedOn))
  const plansByDay = createMemo(() => groupByDay(data().plans, (p) => p.plannedOn))
  const selectedLogs = () => (search().day ? (logsByDay().get(search().day!) ?? []) : [])
  const selectedPlans = () => (search().day ? (plansByDay().get(search().day!) ?? []) : [])

  let viewport: HTMLDivElement | undefined
  let track: HTMLDivElement | undefined
  let snapping: Animation | null = null
  let drag: { x: number; y: number; t: number; dx: number; moving: boolean } | null = null
  let swallowClick = false

  // 月を変えると見出しと下の欄が同時に切り替わり、下の欄は日を選ぶまで「日を選んでください」になる
  const goMonth = (next: string) => setParams({ month: next, day: undefined }, { replace: true })

  // 月が変わると3枚の並びが1つずれるので、同じ描画で真ん中に戻す
  createEffect(
    () => month(),
    () => {
      snapping?.cancel()
      snapping = null
      if (track) track.style.transform = REST
    },
  )

  const snap = async (fromPx: number, dir: -1 | 0 | 1) => {
    if (!viewport || !track) return
    const width = viewport.clientWidth
    const anim = animate(
      track,
      [{ transform: `translateX(${fromPx}px)` }, { transform: `translateX(${-width - dir * width}px)` }],
      { duration: 280, easing: EASE_OUT, fill: 'forwards' },
    )
    snapping = anim
    await anim?.finished.catch(() => undefined)
    if (dir !== 0) return goMonth(addMonths(month(), dir))
    anim?.cancel()
    snapping = null
    track.style.transform = REST
  }

  const onPointerDown = (e: PointerEvent) => {
    swallowClick = false
    if (snapping || e.button !== 0) return
    drag = { x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, moving: false }
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!drag || !viewport || !track) return
    const mx = e.clientX - drag.x
    if (!drag.moving) {
      if (Math.abs(mx) < DRAG_START_PX) return
      // 縦に動かしたらスクロールに任せる
      if (Math.abs(e.clientY - drag.y) > Math.abs(mx)) {
        drag = null
        return
      }
      drag.moving = true
      viewport.setPointerCapture(e.pointerId)
    }
    const width = viewport.clientWidth
    const over = Math.max(0, Math.abs(mx) - width)
    drag.dx = Math.sign(mx) * (Math.min(Math.abs(mx), width) + over * OVERDRAG)
    track.style.transform = `translateX(${-width + drag.dx}px)`
  }

  const onPointerUp = (e: PointerEvent, cancelled = false) => {
    const current = drag
    drag = null
    if (!current?.moving || !viewport) return
    swallowClick = true
    const width = viewport.clientWidth
    const speed = (e.clientX - current.x) / Math.max(1, performance.now() - current.t)
    let dir: -1 | 0 | 1 = 0
    if (!cancelled) {
      if (current.dx < -width * FLIP_RATIO || speed < -FLIP_SPEED) dir = 1
      else if (current.dx > width * FLIP_RATIO || speed > FLIP_SPEED) dir = -1
    }
    void snap(-width + current.dx, dir)
  }

  // めくった指を離したときのクリックで日が開かないようにする
  const swallow = (el: HTMLDivElement) => {
    viewport = el
    el.addEventListener(
      'click',
      (e) => {
        if (!swallowClick) return
        swallowClick = false
        e.preventDefault()
        e.stopPropagation()
      },
      { capture: true },
    )
  }

  const step = (dir: -1 | 1) => {
    if (snapping || !viewport) return
    void snap(-viewport.clientWidth, dir)
  }

  return (
    <main class="px-4 pt-4">
      <Title text="カレンダー" />
      <h1 class="sr-only">カレンダー</h1>
      <PlanViewSwitch current="days" />
      <div class="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="前の月"
          class="-ml-2 flex size-11 items-center justify-center rounded-lg text-lg text-stone-600 active:bg-stone-100"
          onClick={() => step(-1)}
        >
          ‹
        </button>
        <div class="flex items-center gap-2">
          <h2 class="text-xl font-bold" data-month-title>
            {formatMonth(month())}
          </h2>
          <Show when={month() !== monthOf(today)}>
            <a href="/days" class="flex min-h-11 items-center px-1 text-xs font-semibold text-brand-600">
              今月
            </a>
          </Show>
        </div>
        <button
          type="button"
          aria-label="次の月"
          class="-mr-2 flex size-11 items-center justify-center rounded-lg text-lg text-stone-600 active:bg-stone-100"
          onClick={() => step(1)}
        >
          ›
        </button>
      </div>

      <div
        ref={swallow}
        class="-mx-4 touch-pan-y overflow-hidden select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => onPointerUp(e)}
        onPointerCancel={(e) => onPointerUp(e, true)}
      >
        <div ref={(el) => (track = el)} class="flex" style={{ transform: REST }}>
          <For each={months()}>
            {(m) => (
              <div class="w-full shrink-0 px-4" aria-hidden={m === month() ? undefined : 'true'} inert={m !== month()}>
                <Boundary>
                  <MonthGrid month={m} today={today} selectedDay={search().day} />
                </Boundary>
              </div>
            )}
          </For>
        </div>
      </div>

      <Boundary>
        <Show
          when={search().day}
          fallback={
            <p class="mt-6 text-center text-sm text-stone-400" data-day-empty>
              日を選んでください
            </p>
          }
        >
          {(day) => (
            <section class="mt-5" data-selected-day={day()}>
              <div class="mb-1 flex items-center justify-between">
                <h2 class="font-semibold">
                  {formatDay(day())}
                  <span class="ml-2 text-xs font-normal text-stone-500">
                    {day() > today ? '' : agoLabel(day(), today)}
                  </span>
                </h2>
                <a
                  href={`/record?date=${day()}`}
                  class="flex min-h-11 items-center pl-3 text-xs font-semibold text-brand-600"
                >
                  ＋ この日に足す
                </a>
              </div>
              <Show when={selectedPlans().length > 0}>
                <h3 class="mb-1 mt-2 text-xs font-semibold text-stone-500">予定</h3>
                <ul class="divide-y divide-stone-200 rounded-xl border border-dashed border-stone-300 bg-white">
                  <For keyed={(item) => item.id} each={selectedPlans()}>
                    {(plan) => <PlanRow plan={plan()} past={plan().plannedOn < today} />}
                  </For>
                </ul>
              </Show>
              <h3 class="mb-1 mt-3 text-xs font-semibold text-stone-500">作った記録</h3>
              <Show
                when={selectedLogs().length > 0}
                fallback={<p class="py-2 text-sm text-stone-400">この日の記録はありません</p>}
              >
                <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
                  <For keyed={(item) => item.id} each={selectedLogs()}>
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
                          <Show when={log().comment}>
                            <p class="mt-0.5 text-sm text-stone-500">{log().comment}</p>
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
      </Boundary>
    </main>
  )
}

// 1か月のマス。前後の月も同じ形で並べて、指でめくれるようにする
function MonthGrid(props: { month: string; today: string; selectedDay: string | undefined }) {
  const data = createMemo(() => getDays(props.month))
  const logsByDay = createMemo(() => groupByDay(data().logs, (l) => l.cookedOn))
  const plansByDay = createMemo(() => groupByDay(data().plans, (p) => p.plannedOn))
  return (
    <div class="grid grid-cols-7 gap-1 text-center text-xs" role="grid" aria-label={formatMonth(props.month)}>
      <For each={WEEKDAYS}>
        {(w, i) => (
          <div
            role="columnheader"
            class={[
              'pb-1 font-medium',
              i() === 0 ? 'text-red-500' : i() === 6 ? 'text-sky-600' : 'text-stone-500',
            ]}
          >
            {w}
          </div>
        )}
      </For>
      <For each={monthGrid(props.month).flat()}>
        {(date) => (
          <Show when={date} fallback={<div aria-hidden="true" />}>
            {(d) => (
              <DayCell
                date={d()}
                logs={logsByDay().get(d()) ?? []}
                plans={plansByDay().get(d()) ?? []}
                today={props.today}
                selected={props.selectedDay === d()}
              />
            )}
          </Show>
        )}
      </For>
    </div>
  )
}

// 写真のある日はその日の写真(複数あれば最初の1枚)、写真が無ければ料理名の頭文字を出す。
// 記録の無い日のまだ作っていない予定は点線の枠で出し、過ぎた日のものは「作らなかった」として薄く消し線で出す
function DayCell(props: {
  date: string
  logs: LogEntry[]
  plans: PlanEntry[]
  today: string
  selected: boolean
}) {
  const photoKey = () => props.logs.find((l) => l.photoKey)?.photoKey ?? null
  const isToday = () => props.date === props.today
  const dayNumber = () => Number(props.date.slice(8))
  const planOnly = () => props.logs.length === 0 && props.plans.length > 0
  const missed = () => planOnly() && props.date < props.today
  const label = () =>
    [
      formatDay(props.date),
      props.logs.length > 0 ? `記録${props.logs.length}件` : '',
      props.plans.length > 0 ? `${missed() ? '作らなかった予定' : '予定'}${props.plans.length}件` : '',
    ]
      .filter(Boolean)
      .join(' ')

  return (
    <a
      href={daysHref({ month: monthOf(props.date), day: props.date })}
      replace
      noscroll
      draggable={false}
      role="gridcell"
      aria-label={label()}
      aria-current={isToday() ? 'date' : undefined}
      aria-selected={props.selected ? 'true' : 'false'}
      data-day={props.date}
      data-has-photo={photoKey() ? '' : undefined}
      data-plan={planOnly() ? (missed() ? 'missed' : 'planned') : undefined}
      class={[
        'relative flex aspect-square flex-col overflow-hidden rounded-lg border',
        props.selected
          ? 'border-brand-600 ring-2 ring-brand-500'
          : planOnly()
            ? missed()
              ? 'border-dashed border-stone-300 bg-white'
              : isToday()
                ? 'border-dashed border-brand-600 bg-brand-50'
                : 'border-dashed border-brand-500 bg-white'
            : isToday()
              ? 'border-brand-500 bg-brand-50'
              : 'border-stone-200 bg-white',
      ]}
    >
      <Show when={photoKey()}>
        {(key) => (
          <img
            src={photoUrl(key(), 'thumb')}
            alt=""
            loading="lazy"
            draggable={false}
            class="absolute inset-0 size-full object-cover"
          />
        )}
      </Show>
      <span
        class={[
          'relative z-1 m-0.5 self-start rounded px-1 text-[11px] leading-4 tabular-nums',
          isToday()
            ? 'bg-brand-600 font-bold text-white'
            : photoKey()
              ? 'bg-white/85 text-stone-700'
              : 'text-stone-500',
        ]}
      >
        {dayNumber()}
      </span>
      <Show when={!photoKey() && props.logs.length > 0}>
        <span class="relative flex flex-1 items-center justify-center pb-1 text-sm font-semibold text-brand-700">
          {Array.from(props.logs[0]!.dishName)[0]}
        </span>
      </Show>
      <Show when={planOnly()}>
        <span
          class={[
            'relative flex flex-1 items-center justify-center pb-1 text-sm',
            missed() ? 'text-stone-400 line-through' : 'text-brand-600',
          ]}
        >
          {Array.from(props.plans[0]!.dishName)[0]}
        </span>
      </Show>
      <Show when={props.logs.length + props.plans.length > 1}>
        <span class="absolute bottom-0.5 right-0.5 rounded bg-stone-900/60 px-1 text-[10px] leading-4 text-white">
          {props.logs.length + props.plans.length}
        </span>
      </Show>
    </a>
  )
}
