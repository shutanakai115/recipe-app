import { revalidate } from '@solidjs/router'
import { Show, createSignal, onSettled } from 'solid-js'
import { dishLabel } from '~/lib/dishes'
import type { PlanEntry } from '~/worker/queries'
import { client, errorMessage, send, showNotice } from '../api'
import { vtName, waitFor, withViewTransition } from '../motion'
import { RecordSheet } from './RecordSheet'
import { ServingsStepper } from './Sheet'

const ARM_DELAY_MS = 400

const smallButton = 'min-h-11 rounded-lg px-3 text-sm active:bg-stone-100'

// まだ作っていない予定の操作。「作った」で記録のシート、「動かす」で別の日、人数、「やめる」。
// card はトップの献立カード(「作った」を大きく出す)、row は料理の詳細の予定の行
export function PlanActions(props: { plan: PlanEntry; variant: 'card' | 'row' }) {
  const [mode, setMode] = createSignal<'idle' | 'move' | 'cancel' | 'servings'>('idle')
  const [recording, setRecording] = createSignal(false)

  // 別の日へ動かす。カードは元の日から外れる(滑って消える)
  const move = async (to: string) => {
    if (!to || to === props.plan.plannedOn) return setMode('idle')
    const { id, plannedOn: from } = props.plan
    try {
      await send(() => client.api.plans[':id'].$patch({ param: { id }, json: { plannedOn: to } }), {
        revalidate: false,
      })
      await withViewTransition(async () => {
        revalidate()
        setMode('idle')
        await waitFor(
          () => !document.querySelector(`[data-plan-id="${id}"][data-planned-on="${from}"]`),
          1200,
        )
      })
    } catch (e) {
      showNotice(errorMessage(e))
    }
  }

  return (
    <>
      <Show when={mode() === 'idle'}>
        <div class={props.variant === 'card' ? 'flex flex-col gap-1' : '-ml-3 mt-0.5 flex flex-wrap items-center'}>
          <button
            type="button"
            class={
              props.variant === 'card'
                ? 'flex min-h-12 items-center justify-center rounded-xl bg-brand-600 text-lg font-semibold text-white active:bg-brand-700'
                : [smallButton, 'font-semibold text-brand-600 active:bg-brand-50']
            }
            onClick={() => setRecording(true)}
          >
            作った
          </button>
          <div class={props.variant === 'card' ? '-ml-3 flex flex-wrap items-center' : 'contents'}>
            <button type="button" class={[smallButton, 'text-stone-600']} onClick={() => setMode('move')}>
              動かす
            </button>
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
              class={[smallButton, 'text-red-600 active:bg-red-50']}
              onClick={() => setMode('cancel')}
            >
              やめる
            </button>
          </div>
        </div>
      </Show>
      <Show when={mode() === 'move'}>
        <div class="mt-1 flex items-center gap-2">
          <input
            type="date"
            aria-label={`${dishLabel(props.plan.dishName)}を動かす日`}
            class="min-h-11 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 text-base"
            value={props.plan.plannedOn}
            onChange={(e) => void move(e.currentTarget.value)}
          />
          <button type="button" class={[smallButton, 'text-stone-500']} onClick={() => setMode('idle')}>
            やめる
          </button>
        </div>
      </Show>
      <Show when={mode() === 'servings'}>
        <ServingsEditor plan={props.plan} onDone={() => setMode('idle')} />
      </Show>
      <Show when={mode() === 'cancel'}>
        <CancelPlan planId={props.plan.id} openItems={props.plan.openItems} onBack={() => setMode('idle')} />
      </Show>
      <Show when={recording()}>
        <RecordSheet plan={props.plan} onClose={() => setRecording(false)} />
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
          <span class="ml-2 text-xs font-normal text-stone-400">作らなかった</span>
        </Show>
      </p>
      <PlanActions plan={props.plan} variant="row" />
    </li>
  )
}

// 予定をやめる。この予定の材料からだけ足したまだ買っていない物があれば、一緒に消すかをその場で聞く。
// 確定のボタンは出てから400ms押せない(連打で確認を飛ばさないため)
function CancelPlan(props: { planId: string; openItems: number; onBack: () => void }) {
  const [ready, setReady] = createSignal(false)
  const [busy, setBusy] = createSignal(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  onSettled(() => {
    timer = setTimeout(() => setReady(true), ARM_DELAY_MS)
    return () => clearTimeout(timer)
  })

  const run = async (dropItems: boolean) => {
    if (!ready() || busy()) return
    setBusy(true)
    try {
      await send(() =>
        client.api.plans[':id'].$delete({
          param: { id: props.planId },
          query: { items: dropItems ? 'drop' : 'keep' },
        }),
      )
    } catch (e) {
      showNotice(errorMessage(e))
      setBusy(false)
    }
  }

  const confirmClass = () => [
    'min-h-11 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white transition-opacity',
    { 'opacity-60': !ready() || busy() },
  ]

  return (
    <div class="mt-1 flex flex-col gap-1.5 rounded-lg bg-red-50/60 p-2" role="group" aria-label="予定をやめる">
      <Show
        when={props.openItems > 0}
        fallback={<p class="text-sm text-stone-600">この予定をやめますか</p>}
      >
        <p class="text-sm text-stone-600">
          この予定の材料から買い物リストに入れた、まだ買っていない物が{props.openItems}品あります
        </p>
      </Show>
      <div class="flex flex-wrap items-center gap-1">
        <Show
          when={props.openItems > 0}
          fallback={
            <button type="button" aria-disabled={!ready() || busy() ? 'true' : undefined} class={confirmClass()} onClick={() => void run(false)}>
              やめる
            </button>
          }
        >
          <button type="button" aria-disabled={!ready() || busy() ? 'true' : undefined} class={confirmClass()} onClick={() => void run(true)}>
            買う物も消す
          </button>
          <button
            type="button"
            aria-disabled={!ready() || busy() ? 'true' : undefined}
            class={[
              'min-h-11 rounded-lg border border-red-300 bg-white px-3 text-sm font-semibold text-red-700 transition-opacity',
              { 'opacity-60': !ready() || busy() },
            ]}
            onClick={() => void run(false)}
          >
            買う物は残す
          </button>
        </Show>
        <button type="button" class={[smallButton, 'text-stone-500']} onClick={() => props.onBack()}>
          やめない
        </button>
      </div>
    </div>
  )
}
