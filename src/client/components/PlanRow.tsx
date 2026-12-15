import { revalidate } from '@solidjs/router'
import { Show, createMemo, createSignal } from 'solid-js'
import { formatDay, localToday } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { skipKind } from '~/lib/plans'
import type { PlanEntry } from '~/worker/queries'
import { client, errorMessage, getTags, send, showNotice } from '../api'
import { vtName, waitFor, withViewTransition } from '../motion'
import { ConfirmButton } from './ConfirmButton'
import { MoveDayPicker, firstMoveDay } from './MoveDayPicker'
import { ServingsStepper, Sheet } from './Sheet'
import { TagPicker } from './Tags'

const smallButton = 'min-h-11 rounded-lg px-3 text-sm active:bg-stone-100'

// 状態の決まっていない予定の操作。人数・時間と、別の日にずらす・やめる。作ったかどうかはここでは聞かない(食事のいただきますで聞く)
export function PlanActions(props: { plan: PlanEntry }) {
  const [mode, setMode] = createSignal<'idle' | 'servings' | 'meal'>('idle')
  const [moving, setMoving] = createSignal(false)
  const tags = createMemo(() => getTags())
  const mealName = () => tags().tags.find((t) => t.id === props.plan.mealTagId)?.name ?? '時間なし'

  return (
    <>
      <Show when={mode() === 'idle'}>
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
          <button type="button" class={[smallButton, 'text-stone-600']} onClick={() => setMoving(true)}>
            ずらす・やめる
          </button>
        </div>
      </Show>
      <Show when={mode() === 'servings'}>
        <ServingsEditor plan={props.plan} onDone={() => setMode('idle')} />
      </Show>
      <Show when={mode() === 'meal'}>
        <MealEditor plan={props.plan} onDone={() => setMode('idle')} />
      </Show>
      <Show when={moving()}>
        <NotMadeSheet plan={props.plan} onClose={() => setMoving(false)} />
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
    const mealTagId = ids[0]
    if (!mealTagId) return
    try {
      await send(() =>
        client.api.plans[':id'].$patch({ param: { id: props.plan.id }, json: { mealTagId } }),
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
        required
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
      <PlanActions plan={props.plan} />
    </li>
  )
}

// 作らなかった。別の日にずらすか、やめる。先の予定は消し、今日までの予定は「作らなかった」として残す
function NotMadeSheet(props: { plan: PlanEntry; onClose: () => void }) {
  const today = localToday()
  const [date, setDate] = createSignal(() => firstMoveDay(props.plan.plannedOn, today))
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
          <MoveDayPicker value={date()} onChange={setDate} />
          <button
            type="button"
            disabled={busy()}
            class="min-h-11 rounded-xl bg-brand-600 px-4 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
            onClick={() => void move()}
          >
            {formatDay(date())}にずらす
          </button>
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
