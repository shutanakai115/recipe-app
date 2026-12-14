import { revalidate } from '@solidjs/router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { addDays, formatDay, localToday } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { skipKind } from '~/lib/plans'
import { filterDishes, foldKana, searchWords } from '~/lib/search'
import type { PlanEntry } from '~/worker/queries'
import { client, errorMessage, getChoices, getTags, send, showNotice } from '../api'
import { vtName, waitFor, withViewTransition } from '../motion'
import { Boundary } from './Boundary'
import { ConfirmButton } from './ConfirmButton'
import { DishName } from './LinkBadge'
import { type NewLogTarget, RecordForm, RecordSheet } from './ReactionSheet'
import { ServingsStepper, Sheet } from './Sheet'
import { TagPicker } from './Tags'

const smallButton = 'min-h-11 rounded-lg px-3 text-sm active:bg-stone-100'
const secondary =
  'flex min-h-11 flex-1 items-center justify-center rounded-xl border border-stone-300 bg-white px-2 text-sm font-semibold text-stone-700 active:bg-stone-50'

// 状態の決まっていない予定の操作。「予定どおり作った / 別の料理を作った / 作らなかった」と、人数・時間。
// card はトップの献立カード(「予定どおり作った」を大きく出す)、row は料理の詳細の予定の行
export function PlanActions(props: { plan: PlanEntry; variant: 'card' | 'row'; editable?: boolean }) {
  const [mode, setMode] = createSignal<'idle' | 'servings' | 'meal'>('idle')
  const [sheet, setSheet] = createSignal<'cooked' | 'other' | 'notMade' | null>(null)
  const tags = createMemo(() => getTags())
  const mealName = () => tags().tags.find((t) => t.id === props.plan.mealTagId)?.name ?? '時間なし'

  return (
    <>
      <Show when={mode() === 'idle'}>
        <div class={props.variant === 'card' ? 'flex flex-col gap-1.5' : 'mt-1 flex flex-col gap-1.5'}>
          <button
            type="button"
            class={
              props.variant === 'card'
                ? 'flex min-h-12 items-center justify-center rounded-xl bg-brand-600 text-lg font-semibold text-white active:bg-brand-700'
                : 'flex min-h-11 items-center justify-center rounded-xl bg-brand-600 text-sm font-semibold text-white active:bg-brand-700'
            }
            onClick={() => setSheet('cooked')}
          >
            予定どおり作った
          </button>
          <div class="flex gap-1.5">
            <button type="button" class={secondary} onClick={() => setSheet('other')}>
              別の料理を作った
            </button>
            <button type="button" class={secondary} onClick={() => setSheet('notMade')}>
              作らなかった
            </button>
          </div>
          <Show when={props.editable !== false}>
            <div class="-ml-3 flex flex-wrap items-center">
              <button
                type="button"
                class={[smallButton, 'text-stone-600']}
                aria-label={`人数を変える(今は${props.plan.servings}人分)`}
                onClick={() => setMode('servings')}
              >
                {props.plan.servings}人分
              </button>
              <button
                type="button"
                class={[smallButton, 'text-stone-600']}
                aria-label={`時間を変える(今は${mealName()})`}
                onClick={() => setMode('meal')}
              >
                {mealName()}
              </button>
            </div>
          </Show>
        </div>
      </Show>
      <Show when={mode() === 'servings'}>
        <ServingsEditor plan={props.plan} onDone={() => setMode('idle')} />
      </Show>
      <Show when={mode() === 'meal'}>
        <MealEditor plan={props.plan} onDone={() => setMode('idle')} />
      </Show>
      <Show when={sheet() === 'cooked'}>
        <RecordSheet
          plan={props.plan}
          target={{ outcome: 'cooked' }}
          title={`${formatDay(props.plan.plannedOn)} ${dishLabel(props.plan.dishName)}`}
          onClose={() => setSheet(null)}
        />
      </Show>
      <Show when={sheet() === 'other'}>
        <OtherDishSheet plan={props.plan} onClose={() => setSheet(null)} />
      </Show>
      <Show when={sheet() === 'notMade'}>
        <NotMadeSheet plan={props.plan} onClose={() => setSheet(null)} />
      </Show>
    </>
  )
}

// 人数を − ＋ で選んで「決める」で送る(押すたびに送らない)
function ServingsEditor(props: { plan: PlanEntry; onDone: () => void }) {
  const [value, setValue] = createSignal(() => props.plan.servings)
  const [busy, setBusy] = createSignal(false)
  const save = async () => {
    if (busy()) return
    if (value() === props.plan.servings) return props.onDone()
    setBusy(true)
    try {
      await send(() =>
        client.api.plans[':id'].$patch({ param: { id: props.plan.id }, json: { servings: value() } }),
      )
      props.onDone()
    } catch (e) {
      showNotice(errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <div class="mt-1 flex flex-wrap items-center gap-2" role="group" aria-label="人数を変える">
      <ServingsStepper value={value()} onChange={setValue} />
      <button
        type="button"
        disabled={busy()}
        class="min-h-11 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
        onClick={() => void save()}
      >
        決める
      </button>
      <button type="button" class={[smallButton, 'text-stone-500']} onClick={() => props.onDone()}>
        やめる
      </button>
    </div>
  )
}

// 時間(朝食・夕食など)を選ぶと、すぐ送る
function MealEditor(props: { plan: PlanEntry; onDone: () => void }) {
  const choose = async (ids: string[]) => {
    try {
      await send(() =>
        client.api.plans[':id'].$patch({ param: { id: props.plan.id }, json: { mealTagId: ids[0] ?? null } }),
      )
      props.onDone()
    } catch (e) {
      showNotice(errorMessage(e))
    }
  }
  return (
    <div class="mt-1 flex flex-col gap-1">
      <TagPicker
        kind="meal"
        multiple={false}
        selected={props.plan.mealTagId ? [props.plan.mealTagId] : []}
        onChange={(ids) => void choose(ids)}
        label="時間"
      />
      <button type="button" class={[smallButton, 'self-start text-stone-500']} onClick={() => props.onDone()}>
        やめる
      </button>
    </div>
  )
}

// 料理の詳細の「この料理の予定」の1行。日付と操作
export function PlanRow(props: { plan: PlanEntry; showDate: string; past?: boolean }) {
  return (
    <li
      class="px-3 py-2.5"
      data-plan-id={props.plan.id}
      data-planned-on={props.plan.plannedOn}
      style={{ 'view-transition-name': vtName('plan', props.plan.id) }}
    >
      <p class={['text-sm font-medium', props.past ? 'text-stone-500' : 'text-stone-900']}>
        {props.showDate}
        <Show when={props.past}>
          <span class="ml-2 text-xs font-normal text-stone-400">まだ状態が付いていない</span>
        </Show>
      </p>
      <PlanActions plan={props.plan} variant="row" />
    </li>
  )
}

// 別の料理を作った。一覧の料理から選ぶか、一覧に無い名前を打つ。無い名前なら「料理として追加する / 追加しない」。
// 追加しないなら何も記録しない(予定は「別の料理を作った」で閉じる)。選んだら、その料理の記録として反応を付ける
function OtherDishSheet(props: { plan: PlanEntry; onClose: () => void }) {
  const [target, setTarget] = createSignal<{ label: string; target: NewLogTarget } | null>(null)
  let panel: HTMLDivElement | undefined
  return (
    <Sheet
      title={target() ? `${formatDay(props.plan.plannedOn)} ${target()!.label}` : '何を作りましたか'}
      onClose={props.onClose}
      panelRef={(el) => (panel = el)}
    >
      <Boundary>
        <Show
          when={target()}
          fallback={<OtherDishPicker plan={props.plan} onPick={setTarget} onDone={props.onClose} />}
        >
          {(t) => <RecordForm plan={props.plan} target={t().target} panel={() => panel} onDone={props.onClose} />}
        </Show>
      </Boundary>
    </Sheet>
  )
}

function OtherDishPicker(props: {
  plan: PlanEntry
  onPick: (picked: { label: string; target: NewLogTarget }) => void
  onDone: () => void
}) {
  const data = createMemo(() => getChoices(props.plan.plannedOn))
  const [text, setText] = createSignal('')
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const q = () => text().trim()
  const others = () => data().dishes.filter((d) => d.id !== props.plan.dishId)
  const matches = createMemo(() =>
    filterDishes(others(), searchWords(text()), []).sort((a, b) => a.name.localeCompare(b.name, 'ja')),
  )
  const known = () => data().dishes.some((d) => foldKana(d.name) === foldKana(q()))

  // 一覧に無い料理を、料理として追加せずに閉じる
  const closeWithoutRecord = async () => {
    if (busy()) return
    setBusy(true)
    setError(null)
    try {
      await send(() => client.api.plans[':id'].outcome.$post({ param: { id: props.plan.id }, json: { outcome: 'other' } }))
      props.onDone()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <div class="flex flex-col gap-3">
      <p class="text-sm text-stone-600">
        予定は「{dishLabel(props.plan.dishName)}」でした。作った料理を選ぶか、名前を打ってください
      </p>
      <input
        type="search"
        aria-label="作った料理"
        placeholder="料理名でさがす・新しい名前"
        autocomplete="off"
        class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500"
        value={text()}
        onInput={(e) => setText(e.currentTarget.value)}
      />
      <Show when={q() && !known()}>
        <section class="flex flex-col gap-2 rounded-xl border border-dashed border-brand-500 bg-brand-50 p-3" data-new-dish-choice>
          <p class="text-sm font-semibold text-brand-800">「{q()}」は料理の一覧にありません</p>
          <div class="flex gap-2">
            <button
              type="button"
              disabled={busy()}
              class="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-brand-600 px-2 text-sm font-semibold text-white active:bg-brand-700"
              onClick={() => props.onPick({ label: q(), target: { outcome: 'other', name: q() } })}
            >
              料理として追加する
            </button>
            <button
              type="button"
              disabled={busy()}
              class="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-stone-300 bg-white px-2 text-sm font-semibold text-stone-700 active:bg-stone-50"
              onClick={() => void closeWithoutRecord()}
            >
              追加しない
            </button>
          </div>
          <p class="text-xs text-stone-500">追加しないなら何も記録せず、この予定は「別の料理を作った」で閉じます</p>
        </section>
      </Show>
      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
      <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
        <For keyed={(d) => d.id} each={matches()}>
          {(dish) => (
            <li>
              <button
                type="button"
                class="flex min-h-12 w-full items-center px-3 py-2 text-left active:bg-stone-50"
                onClick={() =>
                  props.onPick({ label: dishLabel(dish().name), target: { outcome: 'other', dishId: dish().id } })
                }
              >
                <span class="min-w-0 truncate font-medium">
                  <DishName name={dish().name} url={dish().referenceUrl} />
                </span>
              </button>
            </li>
          )}
        </For>
      </ul>
    </div>
  )
}

// 作らなかった。別の日にずらすか、やめる。先の予定は消し、今日までの予定は「作らなかった」として残す
function NotMadeSheet(props: { plan: PlanEntry; onClose: () => void }) {
  const today = localToday()
  // 初めは次の日(今日までの予定なら明日)
  const [date, setDate] = createSignal(() => addDays(props.plan.plannedOn < today ? today : props.plan.plannedOn, 1))
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  // 別の日へ動かす。カードは元の日から外れる(滑って消える)
  const move = async () => {
    const to = date()
    if (busy() || !to || to === props.plan.plannedOn) return
    const { id, plannedOn: from } = props.plan
    setBusy(true)
    setError(null)
    try {
      await send(() => client.api.plans[':id'].$patch({ param: { id }, json: { plannedOn: to } }), { revalidate: false })
      props.onClose()
      await withViewTransition(async () => {
        revalidate()
        await waitFor(() => !document.querySelector(`[data-plan-id="${id}"][data-planned-on="${from}"]`), 1200)
      })
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  const stop = () =>
    skipKind(props.plan.plannedOn, today) === 'delete'
      ? send(() => client.api.plans[':id'].$delete({ param: { id: props.plan.id } }))
      : send(() =>
          client.api.plans[':id'].outcome.$post({ param: { id: props.plan.id }, json: { outcome: 'skipped' } }),
        )

  return (
    <Sheet title={`${formatDay(props.plan.plannedOn)} ${dishLabel(props.plan.dishName)}`} onClose={props.onClose}>
      <div class="flex flex-col gap-5">
        <section class="flex flex-col gap-2" aria-label="別の日にずらす">
          <h3 class="text-sm font-semibold text-stone-600">別の日にずらす</h3>
          <div class="flex items-center gap-2">
            <input
              type="date"
              aria-label="ずらす日"
              min={today}
              class="min-h-11 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 text-base"
              value={date()}
              onInput={(e) => e.currentTarget.value && setDate(e.currentTarget.value)}
            />
            <button
              type="button"
              disabled={busy()}
              class="min-h-11 shrink-0 rounded-xl bg-brand-600 px-4 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
              onClick={() => void move()}
            >
              {formatDay(date())}にずらす
            </button>
          </div>
        </section>
        <section class="flex flex-col gap-2" aria-label="やめる">
          <h3 class="text-sm font-semibold text-stone-600">やめる</h3>
          <p class="text-sm text-stone-600">
            {skipKind(props.plan.plannedOn, today) === 'delete'
              ? 'この予定を消します。買い物リストのこの料理の材料も外れます'
              : '「作らなかった」として残します(あとで取り消せます)'}
          </p>
          <ConfirmButton
            label="やめる"
            confirmLabel="やめる"
            class="self-start border border-red-300 bg-white text-red-700"
            onConfirm={async () => {
              await stop()
              props.onClose()
            }}
          />
        </section>
        <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
      </div>
    </Sheet>
  )
}
