import { useSearchParams } from '@solidjs/router'
import { Errored, For, Loading, Show, createEffect, createMemo, onSettled } from 'solid-js'
import { monthOf } from '~/lib/calendar'
import {
  cookingKey,
  doneSteps,
  openDish,
  openedDish,
  progressLabel,
  readRecipe,
  servingsNote,
  toggleStep,
} from '~/lib/cooking'
import { isIsoDate, localToday } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { DEFAULT_MEAL_SLOT, MEAL_SLOT_NAMES, type MealSlot, parseMealSlot } from '~/lib/meal-slots'
import { scaleIngredients } from '~/lib/recipe'
import type { PlanEntry } from '~/worker/queries'
import { getDays, getDish, lastAnswer } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { IngredientList } from '../components/RecipeSheet'
import { HINT, LABEL, SUBLABEL, TEXT_ACTION, toggleChip } from '../components/looks'
import { changeCookingLog, cookingLog } from '../cooking-log'

export const cookHref = (day: string, meal: MealSlot) => `/cook?day=${day}&meal=${meal}`

const homeHref = (day: string, today: string) => (day === today ? '/' : `/?day=${day}`)

export function CookPage() {
  const [params] = useSearchParams()
  const today = localToday()
  const day = () => (isIsoDate(params.day) ? params.day : today)
  const slot = (): MealSlot => {
    const parsed = parseMealSlot(params.meal)
    return parsed.ok ? parsed.value : DEFAULT_MEAL_SLOT
  }
  const title = () => `${MEAL_SLOT_NAMES[slot()]}を作る`
  keepScreenOn()
  return (
    <div class="fixed inset-0 z-[25] mx-auto flex max-w-xl flex-col bg-canvas text-ink" data-cook>
      <Title text={title()} />
      <header class="flex shrink-0 items-center justify-between gap-2 border-b-[2.5px] border-ink bg-surface pt-[env(safe-area-inset-top)] pr-2 pl-4">
        <h1 class="min-w-0 truncate py-2 font-display text-lg">{title()}</h1>
        <a href={homeHref(day(), today)} class={[TEXT_ACTION, 'shrink-0 px-3 text-base']} data-cook-done>
          できた
        </a>
      </header>
      <Boundary>
        <Cooking day={day()} slot={slot()} />
      </Boundary>
    </div>
  )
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

function Cooking(props: { day: string; slot: MealSlot }) {
  const data = createMemo(() => getDays(monthOf(props.day)), lastAnswer(getDays, monthOf(props.day)))
  const plans = () =>
    data().plans.filter((p) => p.plannedOn === props.day && p.meal === props.slot && p.outcome === null)
  return (
    <Show
      when={plans().length > 0}
      fallback={<p class={[HINT, 'p-6 text-center']}>この食事に作る料理はありません</p>}
    >
      <Pager plans={plans()} mealKey={cookingKey(props.day, props.slot)} />
    </Show>
  )
}

const useRecipe = (dishId: () => string) => {
  const data = createMemo(() => getDish(dishId()))
  return createMemo(() => readRecipe(data().dish.memo))
}

function Pager(props: { plans: PlanEntry[]; mealKey: string }) {
  let scroller: HTMLDivElement | undefined
  let settle: ReturnType<typeof setTimeout> | undefined
  const tabs = new Map<string, HTMLElement>()

  const activeId = () => {
    const open = openedDish(cookingLog(), props.mealKey)
    return props.plans.find((p) => p.id === open)?.id ?? props.plans[0]!.id
  }
  const indexOf = (planId: string) => Math.max(0, props.plans.findIndex((p) => p.id === planId))
  const open = (planId: string) => changeCookingLog((log) => openDish(log, props.mealKey, planId))
  const scrollTo = (planId: string, behavior: ScrollBehavior) =>
    scroller?.scrollTo({ left: indexOf(planId) * scroller.clientWidth, behavior })
  const pick = (planId: string) => {
    open(planId)
    scrollTo(planId, 'smooth')
  }
  const settleScroll = () => {
    clearTimeout(settle)
    settle = setTimeout(() => {
      if (!scroller) return
      const shown = props.plans[Math.round(scroller.scrollLeft / scroller.clientWidth)]
      if (shown && shown.id !== activeId()) open(shown.id)
    }, 120)
  }

  onSettled(() => {
    scrollTo(activeId(), 'instant')
    return () => clearTimeout(settle)
  })
  createEffect(activeId, (planId) => {
    tabs.get(planId)?.scrollIntoView({ block: 'nearest', inline: 'center' })
  })

  return (
    <>
      <div
        role="tablist"
        aria-label="料理"
        class="flex shrink-0 gap-2 overflow-x-auto border-b-2 border-ink/15 bg-surface px-3 py-2 [scrollbar-width:none]"
        data-cook-tabs
      >
        <For keyed={(p) => p.id} each={props.plans}>
          {(plan) => (
            <button
              ref={(el) => {
                tabs.set(plan().id, el)
              }}
              type="button"
              role="tab"
              id={`cook-tab-${plan().id}`}
              aria-controls={`cook-panel-${plan().id}`}
              aria-selected={plan().id === activeId() ? 'true' : 'false'}
              class={toggleChip(plan().id === activeId())}
              onClick={() => pick(plan().id)}
              data-cook-tab={plan().id}
            >
              <span class="max-w-[8.5rem] truncate">{dishLabel(plan().dishName)}</span>
              <Errored fallback={null}>
                <Loading fallback={null}>
                  <TabProgress plan={plan()} mealKey={props.mealKey} />
                </Loading>
              </Errored>
            </button>
          )}
        </For>
      </div>
      <div
        ref={(el) => (scroller = el)}
        onScroll={settleScroll}
        class="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
        data-cook-pager
      >
        <For keyed={(p) => p.id} each={props.plans}>
          {(plan) => (
            <section
              role="tabpanel"
              id={`cook-panel-${plan().id}`}
              aria-labelledby={`cook-tab-${plan().id}`}
              class="h-full w-full shrink-0 snap-start snap-always overflow-y-auto overscroll-y-contain px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))]"
              data-cook-panel={plan().id}
            >
              <DishPanel plan={plan()} mealKey={props.mealKey} />
            </section>
          )}
        </For>
      </div>
    </>
  )
}

function TabProgress(props: { plan: PlanEntry; mealKey: string }) {
  const recipe = useRecipe(() => props.plan.dishId)
  const label = () => progressLabel(doneSteps(cookingLog(), props.mealKey, props.plan.id), recipe().steps.length)
  return (
    <Show when={label()}>
      <span class="text-xs tabular-nums opacity-80" data-cook-progress>
        {label()}
      </span>
    </Show>
  )
}

function DishPanel(props: { plan: PlanEntry; mealKey: string }) {
  const note = () => servingsNote(props.plan.servings, props.plan.dishServings)
  return (
    <div class="flex flex-col gap-4">
      <h2 class="font-display text-xl leading-snug break-words">{dishLabel(props.plan.dishName)}</h2>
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
