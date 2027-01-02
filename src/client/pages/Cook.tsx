import { useNavigate, useSearchParams } from '@solidjs/router'
import { Errored, For, Loading, Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'
import { monthOf } from '~/lib/calendar'
import {
  cookingKey,
  doneSteps,
  guestChef,
  openDish,
  openedDish,
  progressLabel,
  readRecipe,
  servingsNote,
  toggleStep,
} from '~/lib/cooking'
import { isIsoDate } from '~/lib/dates'
import { formName } from '~/lib/chef-page'
import { dishLabel } from '~/lib/dishes'
import { DEFAULT_MEAL_SLOT, MEAL_SLOT_NAMES, type MealSlot, parseMealSlot } from '~/lib/meal-slots'
import { scaleIngredients } from '~/lib/recipe'
import type { PlanEntry } from '~/worker/queries'
import { houseToday } from '../house-today'
import { getDays, getDish, lastAnswer } from '../api'
import { canGoBackInApp } from '../back'
import { Boundary, Title } from '../components/Boundary'
import { Icon } from '../components/Icon'
import { DishName } from '../components/LinkBadge'
import { IngredientList } from '../components/RecipeSheet'
import { CAPTION_NAME, CAPTION_TAB, HangingUtensils } from '../components/Studio'
import { BUST, type HeadSprite, IDLE_A, frameSrc, isHeadSprite, propSrc } from '../room/sprites'
import { HINT, LABEL, SUBLABEL } from '../components/looks'
import { changeCookingLog, cookingLog } from '../cooking-log'
import { reducedMotion } from '../motion'
import { SWITCH_ON, type Turn, flashSnow, holdSnow, releaseSnow, tuneIn, tuneOut, tuned } from '../tv'

export const cookHref = (day: string, meal: MealSlot) => `/cook?day=${day}&meal=${meal}`

const homeHref = (day: string, today: string) => (day === today ? '/' : `/?day=${day}`)

export function CookPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const today = houseToday()
  const day = () => (isIsoDate(params.day) ? params.day : today)
  const slot = (): MealSlot => {
    const parsed = parseMealSlot(params.meal)
    return parsed.ok ? parsed.value : DEFAULT_MEAL_SLOT
  }
  const title = () => `${MEAL_SLOT_NAMES[slot()]}の料理番組`
  const [shift, setShift] = createSignal(0)
  const swipe = channelSwipe((by) => tuned()?.turn?.(by), setShift)
  const leave = () =>
    flashSnow(() => (canGoBackInApp() ? history.back() : navigate(homeHref(day(), today))), SWITCH_ON)
  keepScreenOn()
  return (
    <div
      ref={swipe.attach}
      class="fixed inset-0 z-[25] mx-auto flex max-w-xl touch-pan-y flex-col bg-canvas text-ink"
      onPointerDown={swipe.down}
      onPointerMove={swipe.move}
      onPointerUp={swipe.up}
      onPointerCancel={swipe.cancel}
      data-cook
    >
      <Title text={title()} />
      <header class="flex shrink-0 items-center gap-1.5 pt-[env(safe-area-inset-top)] pr-3 pl-1">
        <a
          href={homeHref(day(), today)}
          class="flex min-h-11 shrink-0 items-center gap-0.5 px-2 text-sm font-bold text-ink/65"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            leave()
          }}
          data-cook-back
        >
          <Icon name="chevronLeft" class="size-4" />
          戻る
        </a>
        <span class="shrink-0 rounded-md border-2 border-ink bg-accent px-1.5 text-[11px] leading-4 font-black text-surface">
          生
        </span>
        <h1 class="min-w-0 truncate text-xs font-black">{title()}</h1>
      </header>
      <Boundary>
        <Cooking day={day()} slot={slot()} shift={shift()} />
      </Boundary>
      <div aria-hidden="true" class="crt-screen absolute inset-0" />
    </div>
  )
}

const SWIPE_AT = 40
const FOLLOW_MAX = 60

function channelSwipe(turn: Turn, follow: (shift: number) => void) {
  let start: { x: number; y: number; id: number } | null = null
  let sideways = false
  let swallowClick = false
  const finish = (e: PointerEvent, commit: boolean) => {
    if (!start || e.pointerId !== start.id) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    const swiped = commit && Math.abs(dx) > SWIPE_AT && Math.abs(dx) > Math.abs(dy)
    swallowClick = sideways || swiped
    start = null
    sideways = false
    follow(0)
    if (swiped) turn(dx < 0 ? 1 : -1)
    else releaseSnow()
  }
  return {
    attach(el: HTMLElement) {
      el.addEventListener(
        'click',
        (e) => {
          if (!swallowClick) return
          swallowClick = false
          e.preventDefault()
          e.stopPropagation()
        },
        true,
      )
    },
    down(e: PointerEvent) {
      if (!e.isPrimary) return
      start = { x: e.clientX, y: e.clientY, id: e.pointerId }
      sideways = false
      swallowClick = false
    },
    move(e: PointerEvent) {
      if (!start || e.pointerId !== start.id) return
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      if (!sideways) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return
        if (Math.abs(dy) >= Math.abs(dx)) {
          start = null
          return
        }
        sideways = true
      }
      if (!tuned()?.turn || reducedMotion()) return
      follow(Math.sign(dx) * Math.min(FOLLOW_MAX, Math.abs(dx) * 0.5))
      holdSnow(Math.min(0.6, Math.abs(dx) / 150))
    },
    up: (e: PointerEvent) => finish(e, true),
    cancel: (e: PointerEvent) => finish(e, false),
  }
}

function keepScreenOn() {
  if (!('wakeLock' in navigator)) return
  let lock: WakeLockSentinel | null = null
  let closed = false
  const request = () => {
    if (closed || document.visibilityState !== 'visible') return
    navigator.wakeLock.request('screen').then(
      (next) => {
        if (closed) void next.release().catch(() => undefined)
        else lock = next
      },
      () => undefined,
    )
  }
  onSettled(() => {
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      closed = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release().catch(() => undefined)
    }
  })
}

function Cooking(props: { day: string; slot: MealSlot; shift: number }) {
  const data = createMemo(() => getDays(monthOf(props.day)), lastAnswer(getDays, monthOf(props.day)))
  const plans = () =>
    data().plans.filter((p) => p.plannedOn === props.day && p.meal === props.slot && p.outcome === null)
  return (
    <Show
      when={plans().length > 0}
      fallback={<p class={[HINT, 'p-6 text-center']}>この食事に作る料理はありません</p>}
    >
      <Channels plans={plans()} mealKey={cookingKey(props.day, props.slot)} shift={props.shift} />
    </Show>
  )
}

const useRecipe = (dishId: () => string) => {
  const data = createMemo(() => getDish(dishId()))
  return createMemo(() => readRecipe(data().dish.memo))
}

function Channels(props: { plans: PlanEntry[]; mealKey: string; shift: number }) {
  const count = () => props.plans.length
  const index = () => Math.max(0, props.plans.findIndex((p) => p.id === openedDish(cookingLog(), props.mealKey)))
  const at = (by: number) => props.plans[(index() + by + count()) % count()]!
  const turn: Turn = (by) =>
    flashSnow(() => {
      const target = at(by)
      changeCookingLog((log) => openDish(log, props.mealKey, target.id))
    })

  createEffect(
    () => ({ number: index() + 1, count: count(), next: dishLabel(at(1).dishName) }),
    (channel) => {
      tuneIn(channel, turn)
    },
  )
  onSettled(() => {
    for (const plan of props.plans) void getDish(plan.dishId).catch(() => undefined)
    return () => tuneOut()
  })

  return (
    <div class="relative min-h-0 flex-1">
      <For keyed={(p) => p.id} each={[at(0)]}>
        {(plan) => (
          <section
            aria-label={dishLabel(plan().dishName)}
            class={[
              'h-full touch-pan-y overflow-y-auto overscroll-y-contain px-7 pt-1 pb-[calc(6rem+env(safe-area-inset-bottom))]',
              props.shift === 0 ? 'transition-transform duration-200 ease-[cubic-bezier(.2,.9,.3,1.2)]' : '',
            ]}
            style={{ transform: props.shift === 0 ? '' : `translateX(${props.shift}px)` }}
            data-cook-panel={plan().id}
          >
            <DishPanel plan={plan()} mealKey={props.mealKey} />
          </section>
        )}
      </For>
      <Show when={count() > 1}>
        <div class="pointer-events-none absolute inset-x-0 top-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))]">
          <EdgeMarker side="prev" number={((index() - 1 + count()) % count()) + 1} name={dishLabel(at(-1).dishName)} onTurn={() => turn(-1)} />
          <EdgeMarker side="next" number={((index() + 1) % count()) + 1} name={dishLabel(at(1).dishName)} onTurn={() => turn(1)} />
        </div>
      </Show>
    </div>
  )
}

function EdgeMarker(props: { side: 'prev' | 'next'; number: number; name: string; onTurn: () => void }) {
  const prev = () => props.side === 'prev'
  return (
    <button
      type="button"
      aria-label={`チャンネルを${props.name}に変える`}
      class={[
        'pointer-events-auto absolute top-1/2 flex size-11 -translate-y-1/2 items-center',
        prev() ? 'left-0 justify-start' : 'right-0 justify-end',
      ]}
      onClick={() => props.onTurn()}
      data-cook-edge={props.side}
    >
      <span
        aria-hidden="true"
        class={[
          'flex items-center border-2 border-ink bg-ink py-1 font-display text-xs leading-none text-highlight tabular-nums',
          prev() ? 'rounded-r-md border-l-0 pr-1' : 'flex-row-reverse rounded-l-md border-r-0 pl-1',
        ]}
      >
        <Icon name={prev() ? 'chevronLeft' : 'chevronRight'} class="size-3 [stroke-width:3]" />
        {props.number}
      </span>
    </button>
  )
}

function StudioBand(props: { plan: PlanEntry; mealKey: string }) {
  const chef = () => guestChef(props.plan.id)
  const head = () => {
    const form = chef()
    return isHeadSprite(form) ? form : undefined
  }
  return (
    <div class="tile-wall relative h-32 overflow-hidden rounded-[14px] border-[2.5px] border-ink" data-cook-studio>
      <HangingUtensils />
      <Show when={head()}>{(sprite) => <GuestChef head={sprite()} />}</Show>
      <div class="absolute inset-x-0 bottom-0 flex h-8.5 flex-col" data-cook-counter>
        <div class="h-2.5 shrink-0 rounded-t-sm border-y-[2.5px] border-ink bg-surface" />
        <div class="wood-counter flex-1" />
      </div>
      <img src={propSrc('dish-great')} alt="" class="absolute right-19 bottom-7.5 w-8" />
      <span class="absolute right-2 bottom-1 max-w-22 truncate rounded-md border-2 border-ink bg-surface px-1.5 text-[10px] leading-4 font-black">
        {formName(chef())}
      </span>
      <div class="absolute right-26 bottom-2 left-3 flex flex-col items-start">
        <div class="flex items-end gap-1.5">
          <span class={CAPTION_TAB}>本日の一品</span>
          <Errored fallback={null}>
            <Loading fallback={null}>
              <Progress plan={props.plan} mealKey={props.mealKey} />
            </Loading>
          </Errored>
        </div>
        <h2 class={CAPTION_NAME}>
          <DishName name={props.plan.dishName} url={props.plan.referenceUrl} />
        </h2>
      </div>
    </div>
  )
}

function GuestChef(props: { head: HeadSprite }) {
  const bust = () => BUST[props.head]
  return (
    <div
      class="absolute right-0 bottom-7.5 w-25 overflow-hidden"
      style={{ height: `${Math.round(bust().height * bust().cut)}px` }}
      data-cook-chef={props.head}
    >
      <img
        src={frameSrc(props.head, IDLE_A)}
        alt=""
        class="absolute top-0 left-1/2 w-auto max-w-none"
        style={{ height: `${bust().height}px`, transform: `translateX(-${bust().faceX * 100}%)` }}
      />
    </div>
  )
}

function Progress(props: { plan: PlanEntry; mealKey: string }) {
  const recipe = useRecipe(() => props.plan.dishId)
  const label = () => progressLabel(doneSteps(cookingLog(), props.mealKey, props.plan.id), recipe().steps.length)
  return (
    <Show when={label()}>
      <span
        class="mb-1 rounded-md bg-ink px-1.5 font-display text-[10px] leading-4 text-highlight tabular-nums"
        data-cook-progress
      >
        {label()}
      </span>
    </Show>
  )
}

function DishPanel(props: { plan: PlanEntry; mealKey: string }) {
  const note = () => servingsNote(props.plan.servings, props.plan.dishServings)
  return (
    <div class="flex flex-col gap-4">
      <StudioBand plan={props.plan} mealKey={props.mealKey} />
      <section>
        <h3 class={[LABEL, 'mb-1.5']}>
          材料<span class={SUBLABEL}>この予定の{props.plan.servings}人分</span>
        </h3>
        <IngredientList
          items={scaleIngredients(props.plan.ingredients, props.plan.servings, props.plan.dishServings)}
        />
      </section>
      <section>
        <h3 class={[LABEL, 'mb-1.5']}>作り方</h3>
        <Show when={note()}>
          {(text) => (
            <p class="mb-1.5 text-xs font-black text-accent" data-servings-note>
              {text()}
            </p>
          )}
        </Show>
        <Boundary>
          <Steps plan={props.plan} mealKey={props.mealKey} />
        </Boundary>
      </section>
    </div>
  )
}

function Steps(props: { plan: PlanEntry; mealKey: string }) {
  const recipe = useRecipe(() => props.plan.dishId)
  const done = () => doneSteps(cookingLog(), props.mealKey, props.plan.id)
  const toggle = (index: number) => changeCookingLog((log) => toggleStep(log, props.mealKey, props.plan.id, index))
  return (
    <>
      <Show when={recipe().steps.length > 0} fallback={<p class={HINT}>作り方はまだありません</p>}>
        <ol class="flex flex-col gap-2" data-steps>
          <For each={recipe().steps}>
            {(step, index) => (
              <li>
                <button
                  type="button"
                  aria-pressed={done().includes(index()) ? 'true' : 'false'}
                  class={[
                    'flex min-h-11 w-full items-start gap-2.5 rounded-xl border-2 px-3 py-2.5 text-left text-[15px] leading-relaxed font-bold',
                    done().includes(index())
                      ? 'border-dashed border-ink/35 text-ink/45 line-through'
                      : 'border-ink bg-surface text-ink active:brightness-95',
                  ]}
                  onClick={() => toggle(index())}
                  data-step={index()}
                >
                  <span class="w-5 shrink-0 text-right font-display text-sm leading-[1.85] tabular-nums no-underline">
                    {index() + 1}
                  </span>
                  <span class="min-w-0 flex-1 break-words">{step}</span>
                </button>
              </li>
            )}
          </For>
        </ol>
      </Show>
      <Show when={recipe().tips.length > 0}>
        <ul class="mt-3 flex flex-col gap-1" data-tips>
          <For each={recipe().tips}>{(tip) => <li class={[HINT, 'break-words']}>{tip}</li>}</For>
        </ul>
      </Show>
    </>
  )
}
