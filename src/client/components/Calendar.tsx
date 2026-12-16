import { Calendar as MonthCalendar, CalendarDay, CalendarGrid, CalendarWeekday, CalendarWeekdays, CalendarWeeks } from '@ui-sdk/solid/calendar'
import { For, Show, createEffect, createMemo, untrack } from 'solid-js'
import { type CalendarView, addMonths, formatMonth, monthOf, weekDates, weekStart } from '~/lib/calendar'
import { addDays, formatDay } from '~/lib/dates'
import { photoUrl } from '~/lib/photos'
import type { LogEntry, PlanEntry } from '~/worker/queries'
import { getDays, lastAnswer } from '../api'
import { EASE_OUT, animate } from '../motion'
import { Boundary } from './Boundary'
import { Icon } from './Icon'
import { dishInitial } from './LinkBadge'

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

const DRAG_START_PX = 8
const FLIP_RATIO = 0.22
const FLIP_SPEED = 0.4
const OVERDRAG = 0.3
const REST = 'translateX(-100%)'

function groupByDay<T>(items: T[], dayOf: (item: T) => string) {
  const byDay = new Map<string, T[]>()
  for (const item of items) byDay.set(dayOf(item), [...(byDay.get(dayOf(item)) ?? []), item])
  return byDay
}

export function Calendar(props: {
  day: string
  today: string
  view: CalendarView
  onSelect: (day: string, empty: boolean) => void
  onView: (view: CalendarView) => void
  onFlip: (dir: -1 | 1) => void
  minDay?: string
}) {
  const center = () => (props.view === 'week' ? weekStart(props.day) : monthOf(props.day))
  const pages = createMemo(() => {
    const c = center()
    return props.view === 'week'
      ? [addDays(c, -7), c, addDays(c, 7)]
      : [addMonths(c, -1), c, addMonths(c, 1)]
  })
  const heading = () => {
    if (props.view === 'month') return formatMonth(center())
    const start = center()
    return `${formatDay(start)}〜${formatDay(addDays(start, 6))}`
  }

  let viewport: HTMLDivElement | undefined
  let track: HTMLDivElement | undefined
  let snapping: Animation | null = null
  let drag: { x: number; y: number; t: number; dx: number; moving: boolean } | null = null
  let swallowClick = false

  createEffect(
    () => `${props.view}:${center()}`,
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
    if (dir !== 0) return props.onFlip(dir)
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

  // Browsers still fire click when a pointer drag ends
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

  const toggle = (view: CalendarView, label: string) => (
    <button
      type="button"
      aria-pressed={props.view === view ? 'true' : 'false'}
      class={[
        'min-h-10 rounded-lg px-4',
        props.view === view ? 'bg-white font-semibold shadow-sm' : 'text-stone-600',
      ]}
      onClick={() => props.onView(view)}
    >
      {label}
    </button>
  )

  return (
    <section aria-label="カレンダー">
      <div class="mb-2 flex items-center justify-between gap-2">
        <div class="flex min-w-0 items-center">
          <button
            type="button"
            aria-label={props.view === 'week' ? '前の週' : '前の月'}
            class="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-lg text-stone-600 active:bg-stone-100"
            onClick={() => step(-1)}
          >
            <Icon name="chevronLeft" class="size-5" />
          </button>
          <h2 class="truncate text-base font-bold tabular-nums" data-calendar-title>
            {heading()}
          </h2>
          <button
            type="button"
            aria-label={props.view === 'week' ? '次の週' : '次の月'}
            class="flex size-11 shrink-0 items-center justify-center rounded-lg text-lg text-stone-600 active:bg-stone-100"
            onClick={() => step(1)}
          >
            <Icon name="chevronRight" class="size-5" />
          </button>
        </div>
        <div class="flex shrink-0 rounded-xl bg-stone-200 p-1 text-sm" role="group" aria-label="カレンダーの表示">
          {toggle('week', '週')}
          {toggle('month', '月')}
        </div>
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
          <For each={pages()}>
            {(page) => (
              <div
                class="w-full shrink-0 px-4 py-1"
                aria-hidden={page === center() ? undefined : 'true'}
                inert={page !== center()}
              >
                <Boundary>
                  <Show
                    when={props.view === 'week'}
                    fallback={<MonthGrid month={page} today={props.today} day={props.day} minDay={props.minDay} onSelect={props.onSelect} />}
                  >
                    <WeekGrid start={page} today={props.today} day={props.day} minDay={props.minDay} onSelect={props.onSelect} />
                  </Show>
                </Boundary>
              </div>
            )}
          </For>
        </div>
      </div>
    </section>
  )
}

function useDays(months: () => string[]) {
  const unique = () => [...new Set(months())]
  const seen = untrack(unique).map((m) => lastAnswer(getDays, m))
  const data = createMemo(
    () => Promise.all(unique().map((m) => getDays(m))),
    seen.every((s) => s !== undefined) ? { loadingValue: seen.map((s) => s.loadingValue) } : undefined,
  )
  const logsByDay = createMemo(() => groupByDay(data().flatMap((d) => d.logs), (l) => l.cookedOn))
  const plansByDay = createMemo(() => groupByDay(data().flatMap((d) => d.plans), (p) => p.plannedOn))
  return { logsByDay, plansByDay }
}

const weekdayClass = (i: number) =>
  ['pb-1 font-medium', i === 0 ? 'text-red-500' : i === 6 ? 'text-sky-600' : 'text-stone-500']

type GridProps = { today: string; day: string; minDay?: string; onSelect: (day: string, empty: boolean) => void }

function useDayOf(props: GridProps, months: () => string[]) {
  const { logsByDay, plansByDay } = useDays(months)
  return (date: string): Day => ({
    date,
    logs: logsByDay().get(date) ?? [],
    plans: plansByDay().get(date) ?? [],
    today: props.today,
    selected: props.day === date,
    disabled: props.minDay !== undefined && date < props.minDay,
  })
}

function WeekGrid(props: GridProps & { start: string }) {
  const dates = () => weekDates(props.start)
  const dayOf = useDayOf(props, () => [monthOf(dates()[0]!), monthOf(dates()[6]!)])
  return (
    <div class="grid grid-cols-7 gap-1 text-center text-xs" role="grid" aria-label="週">
      <For each={WEEKDAYS}>
        {(w, i) => (
          <div role="columnheader" class={weekdayClass(i())}>
            {w}
          </div>
        )}
      </For>
      <For each={dates()}>
        {(d) => {
          const day = () => dayOf(d)
          return (
            <button
              type="button"
              draggable={false}
              role="gridcell"
              aria-label={dayLabel(day())}
              aria-current={d === props.today ? 'date' : undefined}
              aria-selected={props.day === d ? 'true' : 'false'}
              data-day={d}
              disabled={day().disabled}
              class="rounded-lg"
              onClick={() => props.onSelect(d, isEmpty(day()))}
            >
              <DayFace {...day()} />
            </button>
          )
        }}
      </For>
    </div>
  )
}

function MonthGrid(props: GridProps & { month: string }) {
  const dayOf = useDayOf(props, () => [props.month])
  const select = (date: string) => props.onSelect(date, isEmpty(dayOf(date)))
  return (
    <MonthCalendar
      value={props.day}
      month={props.month}
      today={props.today}
      min={props.minDay}
      weekStartsOn={0}
      showOutsideDays={false}
      locale="ja-JP"
      onValueChange={(value) => typeof value === 'string' && select(value)}
    >
      <CalendarGrid
        aria-label={formatMonth(props.month)}
        class="-m-1 w-[calc(100%+0.5rem)] table-fixed border-separate border-spacing-1 text-center text-xs"
      >
        <CalendarWeekdays>
          {(i) => (
            <CalendarWeekday index={i} class={weekdayClass(i)}>
              {WEEKDAYS[i]}
            </CalendarWeekday>
          )}
        </CalendarWeekdays>
        <CalendarWeeks>
          {(cell) => (
            <Show when={!cell.hidden}>
              <CalendarDay
                value={cell.date}
                aria-label={dayLabel(dayOf(cell.date))}
                data-day={cell.date}
                draggable={false}
                class="rounded-lg p-0 outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                onClick={() => cell.date === props.day && select(cell.date)}
              >
                <DayFace {...dayOf(cell.date)} />
              </CalendarDay>
            </Show>
          )}
        </CalendarWeeks>
      </CalendarGrid>
    </MonthCalendar>
  )
}

type Day = {
  date: string
  logs: LogEntry[]
  plans: PlanEntry[]
  today: string
  selected: boolean
  disabled: boolean
}

const isEmpty = (day: Day) => day.logs.length === 0 && day.plans.length === 0
const planOnly = (day: Day) => day.logs.length === 0 && day.plans.length > 0
const isMissed = (day: Day) =>
  planOnly(day) && (day.date < day.today || day.plans.every((p) => p.outcome !== null))

function dayLabel(day: Day) {
  return [
    formatDay(day.date),
    day.date === day.today ? '今日' : '',
    day.logs.length > 0 ? `記録${day.logs.length}件` : '',
    day.plans.length > 0 ? `${isMissed(day) ? '作らなかった予定' : '予定'}${day.plans.length}件` : '',
  ]
    .filter(Boolean)
    .join(' ')
}

function DayFace(props: Day) {
  const photoKey = () => props.logs.find((l) => l.photoKey)?.photoKey ?? null
  const isToday = () => props.date === props.today
  const dayNumber = () => Number(props.date.slice(8))
  const plan = () => planOnly(props)
  const missed = () => isMissed(props)

  return (
    <div
      data-has-photo={photoKey() ? '' : undefined}
      data-plan={plan() ? (missed() ? 'missed' : 'planned') : undefined}
      class={[
        'relative flex aspect-square min-h-11 flex-col overflow-hidden rounded-lg border',
        props.disabled ? 'opacity-40' : '',
        props.selected
          ? 'border-brand-600 ring-2 ring-brand-500'
          : plan()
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
          isToday() ? 'bg-brand-600 font-bold text-white' : photoKey() ? 'bg-white/85 text-stone-700' : 'text-stone-500',
        ]}
      >
        {dayNumber()}
      </span>
      <Show when={!photoKey() && props.logs.length > 0}>
        <span class="relative flex flex-1 items-center justify-center pb-1 text-sm font-semibold text-brand-700">
          {dishInitial(props.logs[0]!.dishName, props.logs[0]!.referenceUrl)}
        </span>
      </Show>
      <Show when={plan()}>
        <span
          class={[
            'relative flex flex-1 items-center justify-center pb-1 text-sm',
            missed() ? 'text-stone-400 line-through' : 'text-brand-600',
          ]}
        >
          {dishInitial(props.plans[0]!.dishName, props.plans[0]!.referenceUrl)}
        </span>
      </Show>
      <Show when={props.logs.length + props.plans.length > 1}>
        <span class="absolute bottom-0.5 right-0.5 rounded bg-stone-900/60 px-1 text-[10px] leading-4 text-white">
          {props.logs.length + props.plans.length}
        </span>
      </Show>
    </div>
  )
}
