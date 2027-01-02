import { useNavigate, useSearchParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { type CalendarView, monthOf, parseHomeSearch, shiftMonth } from '~/lib/calendar'
import { addDays, agoLabel, formatDay } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { photoUrl } from '~/lib/photos'
import { MEAL_SLOTS, MEAL_SLOT_NAMES, type MealSlot } from '~/lib/meal-slots'
import type { Tag } from '~/lib/tags'
import { canStartCooking } from '~/lib/cooking'
import { finishProgress, mealStatus, sameMeal } from '~/lib/meals'
import type { LogEntry, MealEntry, Member, PlanEntry } from '~/worker/queries'
import { houseToday } from '../house-today'
import { client, errorMessage, getDays, getMe, getMealsToAsk, getTags, lastAnswer, send, showNotice } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { Button } from '../components/Button'
import { Calendar } from '../components/Calendar'
import { Card } from '../components/Card'
import { Chip } from '../components/Chip'
import { Icon } from '../components/Icon'
import { DishName, dishInitial } from '../components/LinkBadge'
import { LogCooks, LogReactions } from '../components/LogReactions'
import { Masthead } from '../components/Masthead'
import { LogPhotoActions, PhotoThumb } from '../components/Photo'
import { AddDishesSheet, FinishMealSheet, StartMealSheet } from '../components/MealSheets'
import { PlaceDishSheet } from '../components/PlaceDishSheet'
import { PlanActions } from '../components/PlanRow'
import { MyReactionSheet } from '../components/ReactionSheet'
import { RecipeSheet } from '../components/RecipeSheet'
import { cookHref } from './Cook'
import { StudioScene } from '../components/Studio'
import { vtName } from '../motion'
import { SWITCH_ON, flashSnow } from '../tv'

const dayTitle = (day: string, today: string) => {
  if (day === today) return '今日'
  if (day === addDays(today, 1)) return '明日'
  return day < today ? agoLabel(day, today) : formatDay(day)
}

export function HomePage() {
  const [params, setParams] = useSearchParams()
  const today = houseToday()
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
      <header class="mb-3 flex items-end justify-between gap-2">
        <Masthead />
        <svg aria-hidden="true" viewBox="0 0 24 24" stroke-width="1.8" class="mb-0.5 size-3.25 text-ink opacity-60">
          <path d="M3 12 Q12 4 21 12 Q12 20 3 12Z" fill="none" stroke="currentColor" />
          <path d="M3 12 Q12 4 21 12Z" fill="currentColor" />
          <circle cx="15" cy="14" r="2.6" fill="currentColor" />
        </svg>
      </header>
      <div class="mb-3">
        <Calendar day={day()} today={today} view={view()} onSelect={tapDay} onView={setView} onFlip={flip} />
      </div>

      <Show when={day() === today}>
        <Boundary>
          <AskCards today={today} />
        </Boundary>
      </Show>

      <div class="mb-3 flex items-center justify-between gap-2">
        <h1 class="flex min-w-0 items-baseline gap-2 truncate">
          <span class="font-display text-lg">{dayTitle(day(), today)}</span>
          <Show when={dayTitle(day(), today) !== formatDay(day())}>
            <span class="text-xs font-bold text-ink/70">{formatDay(day())}</span>
          </Show>
        </h1>
        <Show when={day() !== today}>
          <Button size="chip" onClick={() => select(today)}>
            今日へ
          </Button>
        </Show>
      </div>

      <Boundary>
        <DayCards day={day()} today={today} onPlace={() => setPlacing(true)} />
      </Boundary>

      <Show when={placing()}>
        <PlaceDishSheet date={day()} onClose={() => setPlacing(false)} />
      </Show>

      <div aria-hidden="true" class="crt-screen fixed inset-0 z-10 mx-auto max-w-xl" />
    </main>
  )
}

const mealLabel = (slot: MealSlot | null) => (slot ? MEAL_SLOT_NAMES[slot] : '時間なし')

function AskCards(props: { today: string }) {
  const data = createMemo(() => getMealsToAsk(props.today), lastAnswer(getMealsToAsk, props.today))
  const [answering, setAnswering] = createSignal<ReturnType<typeof asks>[number] | null>(null)
  const [finishing, setFinishing] = createSignal<{ id: string; title: string } | null>(null)
  const asks = () => data().ask
  const label = (m: { date: string; meal: MealSlot }) => `${agoLabel(m.date, props.today)}の${mealLabel(m.meal)}`
  return (
    <Show when={asks().length + data().finish.length > 0}>
      <section class="mb-3 flex flex-col gap-3" aria-label="前の日の食事" data-ask>
        <For keyed={(m) => `${m.date}|${m.meal}`} each={asks()}>
          {(meal) => (
            <Card raised class="flex items-center gap-2.5 py-2 pr-2 pl-3" data-ask-meal={meal().date}>
              <div class="min-w-0 flex-1">
                <p class="text-[10px] font-black text-ink/65">おたより</p>
                <p class="mt-0.5 font-display text-[15px] leading-snug">{label(meal())}はどうだった？</p>
                <p class="text-xs break-words text-ink/70">{meal().plans.map((p) => dishLabel(p.dishName)).join('・')}</p>
              </div>
              <Button variant="accent" class="shrink-0" onClick={() => setAnswering(meal())}>
                答える
              </Button>
            </Card>
          )}
        </For>
        <For keyed={(m) => m.id} each={data().finish}>
          {(meal) => (
            <Card raised class="flex items-center gap-2.5 py-2 pr-2 pl-3" data-ask-finish={meal().id}>
              <div class="min-w-0 flex-1">
                <p class="text-[10px] font-black text-ink/65">おたより</p>
                <p class="mt-0.5 font-display text-[15px] leading-snug">{label(meal())}のごちそうさまがまだです</p>
              </div>
              <Button
                variant="accent"
                class="shrink-0"
                onClick={() => setFinishing({ id: meal().id, title: `${label(meal())}のごちそうさま` })}
              >
                ごちそうさま
              </Button>
            </Card>
          )}
        </For>
      </section>
      <Show when={answering()}>
        {(meal) => (
          <StartMealSheet
            date={meal().date}
            slot={meal().meal}
            label={mealLabel(meal().meal)}
            plans={meal().plans}
            onClose={() => setAnswering(null)}
          />
        )}
      </Show>
      <Show when={finishing()}>
        {(meal) => <FinishMealSheet mealId={meal().id} title={meal().title} onClose={() => setFinishing(null)} />}
      </Show>
    </Show>
  )
}

type DayItem = { kind: 'plan'; plan: PlanEntry } | { kind: 'log'; log: LogEntry }
const planOf = (item: DayItem) => (item.kind === 'plan' ? item.plan : null)
const logOf = (item: DayItem) => (item.kind === 'log' ? item.log : null)
const firstOpenPlanId = (items: DayItem[]) => items.map(planOf).find((p) => p !== null && p.outcome === null)?.id

function DayCards(props: { day: string; today: string; onPlace: () => void }) {
  const data = createMemo(() => getDays(monthOf(props.day)), lastAnswer(getDays, monthOf(props.day)))
  const tags = createMemo(() => getTags(), lastAnswer(getTags))
  const me = createMemo(() => getMe(), lastAnswer(getMe))
  const items = (): (DayItem & { meal: MealSlot | null })[] => [
    ...data()
      .plans.filter((p) => p.plannedOn === props.day)
      .sort((a, b) => Number(a.outcome !== null) - Number(b.outcome !== null))
      .map((plan) => ({ kind: 'plan' as const, plan, meal: plan.meal })),
    ...data()
      .logs.filter((l) => l.cookedOn === props.day)
      .map((log) => ({ kind: 'log' as const, log, meal: log.meal })),
  ]
  const groups = createMemo(() => {
    const all: { key: string; slot: MealSlot | null; label: string; items: DayItem[] }[] = [
      ...MEAL_SLOTS.map((slot) => ({ key: slot, slot, label: MEAL_SLOT_NAMES[slot], items: items().filter((i) => i.meal === slot) })),
      { key: '', slot: null, label: '時間なし', items: items().filter((i) => i.meal === null) },
    ]
    return all.filter((g) => g.items.length > 0).map((g) => ({ ...g, studioPlanId: firstOpenPlanId(g.items) }))
  })

  return (
    <section aria-label={`${formatDay(props.day)}の献立`} data-day-cards={props.day} class="flex flex-col gap-4">
      <For keyed={(g) => g.key} each={groups()}>
        {(group) => (
          <section class="flex flex-col gap-2.5" aria-label={group().label} data-meal-group={group().label}>
            <h2 class="self-start">
              <Chip>{group().slot ? `${group().label}のコーナー` : group().label}</Chip>
            </h2>
            <For keyed={(item) => (item.kind === 'plan' ? item.plan.id : item.log.id)} each={group().items}>
              {(item) => (
                <Show
                  when={planOf(item())}
                  fallback={
                    <Show when={logOf(item())}>
                      {(log) => <LogCard log={log()} members={me().members} tags={tags().tags} />}
                    </Show>
                  }
                >
                  {(plan) => (
                    <Show
                      when={plan().outcome !== null}
                      fallback={
                        <PlanCard
                          plan={plan()}
                          past={props.day < props.today}
                          studio={plan().id === group().studioPlanId}
                        />
                      }
                    >
                      <ClosedPlanCard plan={plan()} />
                    </Show>
                  )}
                </Show>
              )}
            </For>
            <Show when={group().slot}>
              {(slot) => (
                <MealFooter
                  day={props.day}
                  today={props.today}
                  label={group().label}
                  slot={slot()}
                  meal={data().meals.find((m) => sameMeal(m, { date: props.day, meal: slot() })) ?? null}
                  plans={group().items.flatMap((i) => (i.kind === 'plan' && i.plan.outcome === null ? [i.plan] : []))}
                  logs={group().items.flatMap((i) => (i.kind === 'log' ? [i.log] : []))}
                  dishIds={group().items.map((i) => (i.kind === 'plan' ? i.plan.dishId : i.log.dishId))}
                  members={me().members}
                />
              )}
            </Show>
          </section>
        )}
      </For>
      <div class="flex flex-col items-center gap-1">
        <Show when={items().length === 0}>
          <p class="text-xs font-bold text-ink/60">この日の予定はまだありません</p>
        </Show>
        <Button variant="dashed" onClick={() => props.onPlace()}>
          <Icon name="plus" class="size-4" />
          献立に追加
        </Button>
      </div>
    </section>
  )
}

function MealFooter(props: {
  day: string
  today: string
  label: string
  slot: MealSlot
  meal: MealEntry | null
  plans: PlanEntry[]
  logs: LogEntry[]
  dishIds: string[]
  members: Member[]
}) {
  const me = createMemo(() => getMe(), lastAnswer(getMe))
  const [sheet, setSheet] = createSignal<'start' | 'finish' | 'add' | null>(null)
  const status = () => mealStatus(props.day, props.meal !== null, props.today)
  const active = () => props.members.filter((m) => !m.archived)
  const progress = () => finishProgress(active().map((m) => m.id), props.meal?.finishedBy ?? [])
  const nameOf = (id: string) => props.members.find((m) => m.id === id)?.name ?? '?'
  const mine = () => props.meal?.finishedBy.includes(me().session.memberId) ?? false
  const navigate = useNavigate()
  const cooking = () => canStartCooking(props.day, props.meal !== null, props.plans.length, props.today)
  return (
    <>
      <Show when={cooking()}>
        <Button
          variant="primary"
          size="lg"
          class="mb-1 w-full"
          onClick={() => flashSnow(() => navigate(cookHref(props.day, props.slot)), SWITCH_ON)}
          data-start-cooking-button={props.label}
        >
          料理を始める
        </Button>
      </Show>
      <Show when={status() === 'open' && props.plans.length > 0}>
        <Button
          variant={cooking() ? 'secondary' : 'primary'}
          size="lg"
          class="w-full"
          onClick={() => setSheet('start')}
          data-start-meal-button={props.label}
        >
          {props.label}をいただきます
        </Button>
      </Show>
      <Show when={props.meal}>
        {(meal) => (
          <div class="flex flex-col gap-1" data-meal-id={meal().id}>
            <Button
              variant={mine() ? 'secondary' : 'primary'}
              size="lg"
              class="w-full"
              onClick={() => setSheet('finish')}
              data-finish-meal-button
            >
              {mine() ? 'ごちそうさまを直す' : 'ごちそうさま'}
            </Button>
            <div class="flex items-center justify-between gap-2">
              <p class="min-w-0 text-sm text-ink/70" data-finish-progress>
                ごちそうさま：
                {progress().done.length > 0 ? progress().done.map(nameOf).join('・') : 'まだ誰も'}
                <Show when={progress().remaining > 0}>
                  <span> ・ あと{progress().remaining}人</span>
                </Show>
              </p>
              <Button size="chip" onClick={() => setSheet('add')}>
                <Icon name="plus" class="size-3.5" />
                料理を足す
              </Button>
            </div>
          </div>
        )}
      </Show>
      <Show when={sheet() === 'start'}>
        <StartMealSheet
          date={props.day}
          slot={props.slot}
          label={props.label}
          plans={props.plans}
          onClose={() => setSheet(null)}
        />
      </Show>
      <Show when={sheet() === 'finish' && props.meal}>
        {(meal) => (
          <FinishMealSheet
            mealId={meal().id}
            title={`${formatDay(props.day)} ${props.label}のごちそうさま`}
            onClose={() => setSheet(null)}
          />
        )}
      </Show>
      <Show when={sheet() === 'add' && props.meal}>
        {(meal) => (
          <AddDishesSheet
            mealId={meal().id}
            cooks={[...new Set(props.logs.filter((l) => l.mealId === meal().id).flatMap((l) => l.cooks))]}
            date={props.day}
            label={props.label}
            exclude={props.dishIds}
            onClose={() => setSheet(null)}
          />
        )}
      </Show>
    </>
  )
}

function DishThumb(props: { photoKey: string | null; name: string; url: string | null; still?: boolean }) {
  return (
    <Show
      when={props.photoKey}
      fallback={
        <span
          aria-hidden="true"
          class="flex size-12 shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-ink/55 bg-wall font-display text-xl text-ink/55"
        >
          {dishInitial(props.name, props.url)}
        </span>
      }
    >
      {(key) => (
        <Show
          when={props.still}
          fallback={<PhotoThumb photoKey={key()} alt={dishLabel(props.name)} class="size-12 border-2 border-ink" />}
        >
          <img
            src={photoUrl(key(), 'thumb')}
            alt=""
            loading="lazy"
            class="size-12 shrink-0 rounded-lg border-2 border-ink object-cover"
          />
        </Show>
      )}
    </Show>
  )
}

function PlanCard(props: { plan: PlanEntry; past: boolean; studio: boolean }) {
  const [reading, setReading] = createSignal(false)
  return (
    <Card
      raised={props.studio}
      class="overflow-hidden"
      data-plan-id={props.plan.id}
      data-planned-on={props.plan.plannedOn}
      style={{ 'view-transition-name': vtName('plan', props.plan.id) }}
    >
      <Show
        when={props.studio}
        fallback={
          <button
            type="button"
            class="flex w-full items-center gap-2.5 px-1.5 pt-1.5 text-left"
            aria-label={`${dishLabel(props.plan.dishName)}のレシピを見る`}
            onClick={() => setReading(true)}
            data-open-recipe
          >
            <DishThumb photoKey={props.plan.photoKey} name={props.plan.dishName} url={props.plan.referenceUrl} still />
            <span class="min-w-0 flex-1 font-black break-words">
              <DishName name={props.plan.dishName} url={props.plan.referenceUrl} />
            </span>
          </button>
        }
      >
        <StudioScene
          dishId={props.plan.dishId}
          dishName={props.plan.dishName}
          referenceUrl={props.plan.referenceUrl}
          photoKey={props.plan.photoKey}
          onOpen={() => setReading(true)}
        />
      </Show>
      <div class="flex flex-col px-3 pt-1 pb-1.5">
        <Show when={props.past}>
          <p class="pt-1.5">
            <Chip tone="highlight">まだ状態が付いていない予定</Chip>
          </p>
        </Show>
        <Show when={props.plan.note}>
          <p class="pt-1.5 text-sm break-words text-ink/70">{props.plan.note}</p>
        </Show>
        <PlanActions plan={props.plan}>
          <Button size="chip" onClick={() => setReading(true)}>
            材料とレシピ
          </Button>
        </PlanActions>
      </div>
      <Show when={reading()}>
        <RecipeSheet
          dishId={props.plan.dishId}
          dishName={props.plan.dishName}
          servings={props.plan.servings}
          onClose={() => setReading(false)}
        />
      </Show>
    </Card>
  )
}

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
    <Card
      class="flex items-center gap-2.5 py-0.5 pr-1.5 pl-3"
      data-plan-id={props.plan.id}
      data-planned-on={props.plan.plannedOn}
      data-outcome={props.plan.outcome}
    >
      <div class="min-w-0 flex-1 py-1.5">
        <p class="text-[10px] font-black text-ink/60">
          {props.plan.outcome === 'skipped' ? '作らなかった' : '別の料理を作った(記録なし)'}
        </p>
        <p class="truncate text-sm font-bold text-ink/50 line-through">
          <DishName name={props.plan.dishName} url={props.plan.referenceUrl} />
        </p>
      </div>
      <Button size="chip" disabled={busy()} onClick={() => void undo()}>
        <Icon name="undo" class="size-3.5" />
        取り消す
      </Button>
    </Card>
  )
}

function LogCard(props: { log: LogEntry; members: Member[]; tags: Tag[] }) {
  const me = createMemo(() => getMe(), lastAnswer(getMe))
  const [reacting, setReacting] = createSignal(false)
  const mine = () =>
    props.log.reactions.some((r) => r.memberId === me().session.memberId) ||
    props.log.comments.some((c) => c.memberId === me().session.memberId)
  return (
    <Card class="flex items-start gap-2.5 py-1.5 pr-2.5 pl-1.5" data-log-id={props.log.id}>
      <DishThumb photoKey={props.log.photoKey} name={props.log.dishName} url={props.log.referenceUrl} />
      <div class="min-w-0 flex-1">
        <div class="flex items-start gap-2">
          <a
            href={`/dishes/${encodeURIComponent(props.log.dishId)}`}
            class="flex min-h-12 min-w-0 flex-1 items-center font-black break-words"
          >
            <DishName name={props.log.dishName} url={props.log.referenceUrl} />
          </a>
          <Chip tone="done" class="mt-3.5 shrink-0">
            {props.log.mealId && !props.log.planned ? '予定になかった料理' : '作った'}
          </Chip>
        </div>
        <LogReactions log={props.log} members={props.members} tags={props.tags} />
        <LogCooks cooks={props.log.cooks} members={props.members} />
        <Show when={!props.log.mealId}>
          <Button size="chip" onClick={() => setReacting(true)} data-my-reaction>
            {mine() ? '自分の反応を直す' : '自分の反応を付ける'}
          </Button>
        </Show>
        <LogPhotoActions logId={props.log.id} photoKey={props.log.photoKey} />
      </div>
      <Show when={reacting()}>
        <MyReactionSheet
          log={props.log}
          title={`${formatDay(props.log.cookedOn)} ${dishLabel(props.log.dishName)}`}
          onClose={() => setReacting(false)}
        />
      </Show>
    </Card>
  )
}
