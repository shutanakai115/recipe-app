import { useSearchParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { type CalendarView, monthOf, parseHomeSearch, shiftMonth } from '~/lib/calendar'
import { addDays, agoLabel, formatDay, localToday } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import type { Tag } from '~/lib/tags'
import { finishProgress, mealStatus, sameMeal } from '~/lib/meals'
import type { LogEntry, MealEntry, Member, PlanEntry } from '~/worker/queries'
import { client, errorMessage, getDays, getMe, getMealsToAsk, getTags, send, showNotice } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { Calendar } from '../components/Calendar'
import { Icon } from '../components/Icon'
import { DishName, dishInitial } from '../components/LinkBadge'
import { LogCooks, LogReactions } from '../components/LogReactions'
import { LogPhotoActions, PhotoThumb } from '../components/Photo'
import { AddDishesSheet, FinishMealSheet, StartMealSheet } from '../components/MealSheets'
import { PlaceDishSheet } from '../components/PlaceDishSheet'
import { PlanActions } from '../components/PlanRow'
import { MyReactionSheet } from '../components/ReactionSheet'
import { RecipeSheet } from '../components/RecipeSheet'
import { vtName } from '../motion'

const dayTitle = (day: string, today: string) => {
  if (day === today) return '今日'
  if (day === addDays(today, 1)) return '明日'
  return day < today ? agoLabel(day, today) : formatDay(day)
}

// トップ(予定)。上に週・月のカレンダー、その下に選んだ日の見出しと献立カード(料理ごとに1枚、時間ごとにまとめ、最後に「献立に追加」)。
// 今日を開いたときは、いただきますを押さなかった前の日の食事と、自分がごちそうさまを送っていない前の日の食事を、献立カードの上で聞く。
// 日を押すと下のカードがその日に替わる。今日から先の空の日を押したときは、そのまま献立に追加するシートを出す。初めは今日・週の表示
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
      <div class="mb-4">
        <Calendar day={day()} today={today} view={view()} onSelect={tapDay} onView={setView} onFlip={flip} />
      </div>
      <div class="mb-3 flex items-center justify-between gap-2">
        <h1 class="min-w-0 truncate text-xl font-bold">
          {dayTitle(day(), today)}
          <Show when={dayTitle(day(), today) !== formatDay(day())}>
            <span class="ml-2 text-sm font-normal text-stone-500">{formatDay(day())}</span>
          </Show>
        </h1>
        <Show when={day() !== today}>
          <button
            type="button"
            class="flex min-h-11 shrink-0 items-center px-3 text-sm font-semibold text-brand-600"
            onClick={() => select(today)}
          >
            今日へ
          </button>
        </Show>
      </div>

      <Show when={day() === today}>
        <Boundary>
          <AskCards today={today} />
        </Boundary>
      </Show>

      <Boundary>
        <DayCards day={day()} today={today} onPlace={() => setPlacing(true)} />
      </Boundary>

      <Show when={placing()}>
        <PlaceDishSheet date={day()} onClose={() => setPlacing(false)} />
      </Show>
    </main>
  )
}

const mealLabel = (tags: Tag[], mealTagId: string | null) => tags.find((t) => t.id === mealTagId)?.name ?? '時間なし'

// 上の枠。いただきますを押さなかった前の日の食事を「昨日の夕食はどうだった？」と聞き、
// この端末の人がごちそうさまを送っていない前の日の食事を出す(自分の分だけ。相手が送ったかどうかは見ない)
function AskCards(props: { today: string }) {
  const data = createMemo(() => getMealsToAsk(props.today))
  const tags = createMemo(() => getTags())
  const [answering, setAnswering] = createSignal<ReturnType<typeof asks>[number] | null>(null)
  const [finishing, setFinishing] = createSignal<{ id: string; title: string } | null>(null)
  // 0015 で時間の無い予定は夕食にしたので、ここに来るのは時間のある食事だけ(型を絞るために外す)
  const asks = () => data().ask.flatMap((m) => (m.mealTagId ? [{ ...m, mealTagId: m.mealTagId }] : []))
  const label = (m: { date: string; mealTagId: string | null }) =>
    `${agoLabel(m.date, props.today)}の${mealLabel(tags().tags, m.mealTagId)}`
  return (
    <Show when={asks().length + data().finish.length > 0}>
      <section class="mb-4 flex flex-col gap-3" aria-label="前の日の食事" data-ask>
        <For keyed={(m) => `${m.date}|${m.mealTagId}`} each={asks()}>
          {(meal) => (
            <article class="rounded-2xl border border-amber-300 bg-amber-50 p-3" data-ask-meal={meal().date}>
              <p class="font-semibold text-stone-800">{label(meal())}はどうだった？</p>
              <p class="mb-2 text-sm text-stone-600">{meal().plans.map((p) => dishLabel(p.dishName)).join('・')}</p>
              <button
                type="button"
                class="flex min-h-11 w-full items-center justify-center rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700"
                onClick={() => setAnswering(meal())}
              >
                答える
              </button>
            </article>
          )}
        </For>
        <For keyed={(m) => m.id} each={data().finish}>
          {(meal) => (
            <article class="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3" data-ask-finish={meal().id}>
              <p class="min-w-0 flex-1 font-semibold text-stone-800">{label(meal())}のごちそうさまがまだです</p>
              <button
                type="button"
                class="min-h-11 shrink-0 rounded-xl bg-brand-600 px-4 font-semibold text-white active:bg-brand-700"
                onClick={() => setFinishing({ id: meal().id, title: `${label(meal())}のごちそうさま` })}
              >
                ごちそうさま
              </button>
            </article>
          )}
        </For>
      </section>
      <Show when={answering()}>
        {(meal) => (
          <StartMealSheet
            date={meal().date}
            mealTagId={meal().mealTagId}
            label={mealLabel(tags().tags, meal().mealTagId)}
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

// その日の献立。時間(朝食・昼食・夕食・夜食…)ごとにまとめ、料理ごとに1枚のカードを縦に並べ、最後に「献立に追加」
function DayCards(props: { day: string; today: string; onPlace: () => void }) {
  const data = createMemo(() => getDays(monthOf(props.day)))
  const tags = createMemo(() => getTags())
  const meals = () => tags().tags.filter((t) => t.kind === 'meal')
  const items = (): (DayItem & { mealTagId: string | null })[] => [
    ...data()
      .plans.filter((p) => p.plannedOn === props.day)
      .sort((a, b) => Number(a.outcome !== null) - Number(b.outcome !== null))
      .map((plan) => ({ kind: 'plan' as const, plan, mealTagId: plan.mealTagId })),
    ...data()
      .logs.filter((l) => l.cookedOn === props.day)
      .map((log) => ({ kind: 'log' as const, log, mealTagId: log.mealTagId })),
  ]
  // 時間のタグの順。前の版の、時間の無い記録は最後の「時間なし」に出す(いただきますは出さない)
  const groups = createMemo(() => {
    const known = new Set(meals().map((m) => m.id))
    const all: { key: string; mealTagId: string | null; label: string; items: DayItem[] }[] = [
      ...meals().map((m) => ({ key: m.id, mealTagId: m.id, label: m.name, items: items().filter((i) => i.mealTagId === m.id) })),
      { key: '', mealTagId: null, label: '時間なし', items: items().filter((i) => !i.mealTagId || !known.has(i.mealTagId)) },
    ]
    return all.filter((g) => g.items.length > 0)
  })

  return (
    <section aria-label={`${formatDay(props.day)}の献立`} data-day-cards={props.day} class="flex flex-col gap-3">
      <For keyed={(g) => g.key} each={groups()}>
        {(group) => (
          <section class="flex flex-col gap-2" aria-label={group().label} data-meal-group={group().label}>
            <h2 class="flex items-center gap-1 text-sm font-semibold text-stone-600">
              <Icon name="clock" class="size-4 text-stone-400" />
              {group().label}
            </h2>
            <For keyed={(item) => (item.kind === 'plan' ? item.plan.id : item.log.id)} each={group().items}>
              {(item) => (
                <Show
                  when={planOf(item())}
                  fallback={
                    <Show when={logOf(item())}>
                      {(log) => <LogCard log={log()} members={data().members} tags={tags().tags} />}
                    </Show>
                  }
                >
                  {(plan) => (
                    <Show when={plan().outcome !== null} fallback={<PlanCard plan={plan()} past={props.day < props.today} />}>
                      <ClosedPlanCard plan={plan()} />
                    </Show>
                  )}
                </Show>
              )}
            </For>
            <Show when={group().mealTagId}>
              {(mealTagId) => (
                <MealFooter
                  day={props.day}
                  today={props.today}
                  label={group().label}
                  mealTagId={mealTagId()}
                  meal={data().meals.find((m) => sameMeal(m, { date: props.day, mealTagId: mealTagId() })) ?? null}
                  plans={group().items.flatMap((i) => (i.kind === 'plan' && i.plan.outcome === null ? [i.plan] : []))}
                  logs={group().items.flatMap((i) => (i.kind === 'log' ? [i.log] : []))}
                  dishIds={group().items.map((i) => (i.kind === 'plan' ? i.plan.dishId : i.log.dishId))}
                  members={data().members}
                />
              )}
            </Show>
          </section>
        )}
      </For>
      <button
        type="button"
        class="flex min-h-14 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-500 bg-white px-4 py-3 font-semibold text-brand-600 active:bg-brand-50"
        onClick={() => props.onPlace()}
      >
        <span class="flex items-center gap-1">
          <Icon name="plus" class="size-5" />
          献立に追加
        </span>
        <Show when={items().length === 0}>
          <span class="text-xs font-normal text-stone-500">この日の予定はまだありません</span>
        </Show>
      </button>
    </section>
  )
}

// 食事の枠の下。いただきますの前は「夕食をいただきます」(明日からの食事には出さない)、
// いただきますのあとは「ごちそうさま」と、誰が送ったか・あと何人か、料理を足すボタン
function MealFooter(props: {
  day: string
  today: string
  label: string
  mealTagId: string
  meal: MealEntry | null
  plans: PlanEntry[]
  logs: LogEntry[]
  dishIds: string[]
  members: Member[]
}) {
  const me = createMemo(() => getMe())
  const [sheet, setSheet] = createSignal<'start' | 'finish' | 'add' | null>(null)
  const status = () => mealStatus(props.day, props.meal !== null, props.today)
  const active = () => props.members.filter((m) => !m.archived)
  const progress = () => finishProgress(active().map((m) => m.id), props.meal?.finishedBy ?? [])
  const nameOf = (id: string) => props.members.find((m) => m.id === id)?.name ?? '?'
  const mine = () => props.meal?.finishedBy.includes(me().session.memberId) ?? false
  return (
    <>
      <Show when={status() === 'open' && props.plans.length > 0}>
        <button
          type="button"
          class="flex min-h-12 items-center justify-center rounded-xl bg-brand-600 text-lg font-semibold text-white active:bg-brand-700"
          onClick={() => setSheet('start')}
          data-start-meal-button={props.label}
        >
          {props.label}をいただきます
        </button>
      </Show>
      <Show when={props.meal}>
        {(meal) => (
          <div class="flex flex-col gap-1" data-meal-id={meal().id}>
            <button
              type="button"
              class={[
                'flex min-h-12 items-center justify-center rounded-xl text-lg font-semibold active:bg-brand-700',
                mine() ? 'border border-brand-500 bg-white text-brand-700' : 'bg-brand-600 text-white',
              ]}
              onClick={() => setSheet('finish')}
              data-finish-meal-button
            >
              {mine() ? 'ごちそうさまを直す' : 'ごちそうさま'}
            </button>
            <div class="flex items-center justify-between gap-2">
              <p class="min-w-0 text-sm text-stone-600" data-finish-progress>
                ごちそうさま：
                {progress().done.length > 0 ? progress().done.map(nameOf).join('・') : 'まだ誰も'}
                <Show when={progress().remaining > 0}>
                  <span class="text-stone-500"> ・ あと{progress().remaining}人</span>
                </Show>
              </p>
              <button
                type="button"
                class="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand-600 active:bg-brand-50"
                onClick={() => setSheet('add')}
              >
                <Icon name="plus" class="size-4" />
                料理を足す
              </button>
            </div>
          </div>
        )}
      </Show>
      <Show when={sheet() === 'start'}>
        <StartMealSheet
          date={props.day}
          mealTagId={props.mealTagId}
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

// 状態の決まっていない予定のカード
// 押すと、下からレシピのシートが出る
function PlanCard(props: { plan: PlanEntry; past: boolean }) {
  const [reading, setReading] = createSignal(false)
  return (
    <article
      class="rounded-2xl border border-dashed border-stone-300 bg-white p-3"
      data-plan-id={props.plan.id}
      data-planned-on={props.plan.plannedOn}
      style={{ 'view-transition-name': vtName('plan', props.plan.id) }}
    >
      <button
        type="button"
        class="mb-2 flex w-full items-start gap-3 text-left"
        aria-label={`${dishLabel(props.plan.dishName)}のレシピを見る`}
        onClick={() => setReading(true)}
        data-open-recipe
      >
        <DishThumb photoKey={props.plan.photoKey} name={props.plan.dishName} url={props.plan.referenceUrl} />
        <span class="min-w-0 flex-1">
          <span class="block text-xs text-stone-500">{props.past ? 'まだ状態が付いていない予定' : '予定'}</span>
          <span class="block text-xl font-bold break-words text-stone-900">
            <DishName name={props.plan.dishName} url={props.plan.referenceUrl} />
          </span>
          <span class="block text-sm text-stone-500">{props.plan.servings}人分</span>
          <Show when={props.plan.note}>
            <span class="block text-sm text-stone-500">{props.plan.note}</span>
          </Show>
        </span>
        <Icon name="chevronRight" class="size-5 shrink-0 self-center text-stone-400" />
      </button>
      <PlanActions plan={props.plan} />
      <Show when={reading()}>
        <RecipeSheet
          dishId={props.plan.dishId}
          dishName={props.plan.dishName}
          servings={props.plan.servings}
          onClose={() => setReading(false)}
        />
      </Show>
    </article>
  )
}

// 「作らなかった」「別の料理を作った(記録しなかった)」予定。取り消すと、状態の決まっていない予定に戻る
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
    <article
      class="flex items-center gap-3 rounded-2xl border border-stone-200 bg-stone-100/70 px-3 py-2"
      data-plan-id={props.plan.id}
      data-planned-on={props.plan.plannedOn}
      data-outcome={props.plan.outcome}
    >
      <div class="min-w-0 flex-1">
        <p class="text-xs text-stone-500">
          {props.plan.outcome === 'skipped' ? '作らなかった' : '別の料理を作った(記録なし)'}
        </p>
        <p class="truncate text-stone-500 line-through">
          <DishName name={props.plan.dishName} url={props.plan.referenceUrl} />
        </p>
      </div>
      <button
        type="button"
        disabled={busy()}
        class="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-3 text-sm text-stone-600 active:bg-stone-200"
        onClick={() => void undo()}
      >
        <Icon name="undo" class="size-4" />
        取り消す
      </button>
    </article>
  )
}

// 作った記録のカード。反応とコメントは一人ずつ出し、この端末の人の分はここから付け直す
function LogCard(props: { log: LogEntry; members: Member[]; tags: Tag[] }) {
  const me = createMemo(() => getMe())
  const [reacting, setReacting] = createSignal(false)
  const mine = () =>
    props.log.reactions.some((r) => r.memberId === me().session.memberId) ||
    props.log.comments.some((c) => c.memberId === me().session.memberId)
  return (
    <article class="rounded-2xl border border-stone-200 bg-white p-3" data-log-id={props.log.id}>
      <div class="flex items-start gap-3">
        <DishThumb photoKey={props.log.photoKey} name={props.log.dishName} url={props.log.referenceUrl} />
        <div class="min-w-0 flex-1">
          <p class="flex items-center gap-1 text-xs font-semibold text-emerald-700">
            {props.log.mealId && !props.log.planned ? '予定になかった料理' : '作った'}
            <Icon name="check" class="size-3.5" />
          </p>
          <a
            href={`/dishes/${encodeURIComponent(props.log.dishId)}`}
            class="block text-xl font-bold break-words text-stone-900"
          >
            <DishName name={props.log.dishName} url={props.log.referenceUrl} />
          </a>
          <LogReactions log={props.log} members={props.members} tags={props.tags} />
          <LogCooks cooks={props.log.cooks} members={props.members} />
          {/* いただきますで作った記録の反応は、食事のごちそうさまから付ける */}
          <Show when={!props.log.mealId}>
            <div class="-ml-3 flex flex-wrap items-center">
              <button
                type="button"
                class="min-h-11 rounded-lg px-3 text-sm font-semibold text-brand-600 active:bg-brand-50"
                onClick={() => setReacting(true)}
                data-my-reaction
              >
                {mine() ? '自分の反応を直す' : '自分の反応を付ける'}
              </button>
            </div>
          </Show>
          <LogPhotoActions logId={props.log.id} photoKey={props.log.photoKey} />
        </div>
      </div>
      <Show when={reacting()}>
        <MyReactionSheet
          log={props.log}
          title={`${formatDay(props.log.cookedOn)} ${dishLabel(props.log.dishName)}`}
          onClose={() => setReacting(false)}
        />
      </Show>
    </article>
  )
}
