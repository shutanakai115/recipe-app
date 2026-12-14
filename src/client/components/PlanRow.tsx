import { revalidate } from '@solidjs/router'
import { Show, createSignal, onSettled } from 'solid-js'
import type { PlanEntry } from '~/worker/queries'
import { client, errorMessage, send, showNotice } from '../api'
import { vtName, waitFor, withViewTransition } from '../motion'

const ARM_DELAY_MS = 400

const smallButton = 'min-h-11 rounded-lg px-3 text-sm active:bg-stone-100'

// 予定の1行。作った予定は印だけ、まだの予定は「作った」「動かす」「やめる」を出す。
// showDate は日ごとに並べない画面(料理の詳細など)で日付を出すとき
export function PlanRow(props: { plan: PlanEntry; showDate?: string; past?: boolean }) {
  const [mode, setMode] = createSignal<'idle' | 'move' | 'cancel'>('idle')

  // 別の日へ動かす。献立の画面では、行が新しい日へ滑る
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
        // 読み直したリストで、行が元の日から外れるのを待つ(画面に出ない日へ動かしたときは消える)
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
    <li
      class="px-3 py-2.5"
      data-plan-id={props.plan.id}
      data-planned-on={props.plan.plannedOn}
      style={{ 'view-transition-name': vtName('plan', props.plan.id) }}
    >
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0 flex-1">
          <Show when={props.showDate}>
            {(label) => <p class="text-xs text-stone-500">{label()}</p>}
          </Show>
          <a
            href={`/dishes/${encodeURIComponent(props.plan.dishId)}`}
            class={['font-medium', props.past && !props.plan.cookLogId ? 'text-stone-500' : 'text-stone-900']}
          >
            {props.plan.dishName}
          </a>
          <Show when={props.plan.note}>
            <p class="text-sm text-stone-500">{props.plan.note}</p>
          </Show>
          <Show when={props.past && !props.plan.cookLogId}>
            <p class="text-xs text-stone-400">作らなかった</p>
          </Show>
        </div>
        <Show when={props.plan.cookLogId}>
          <span class="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
            作った ✓
          </span>
        </Show>
      </div>
      <Show when={!props.plan.cookLogId}>
        <Show
          when={mode() === 'idle'}
          fallback={
            <Show
              when={mode() === 'move'}
              fallback={
                <CancelPlan
                  planId={props.plan.id}
                  openItems={props.plan.openItems}
                  onBack={() => setMode('idle')}
                />
              }
            >
              <div class="mt-1 flex items-center gap-2">
                <input
                  type="date"
                  aria-label={`${props.plan.dishName}を動かす日`}
                  class="min-h-11 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 text-base"
                  value={props.plan.plannedOn}
                  onChange={(e) => void move(e.currentTarget.value)}
                />
                <button type="button" class={[smallButton, 'text-stone-500']} onClick={() => setMode('idle')}>
                  やめる
                </button>
              </div>
            </Show>
          }
        >
          <div class="-ml-3 mt-0.5 flex flex-wrap items-center">
            <a
              href={`/record?plan=${encodeURIComponent(props.plan.id)}`}
              class={[smallButton, 'flex items-center font-semibold text-brand-600 active:bg-brand-50']}
            >
              作った
            </a>
            <button type="button" class={[smallButton, 'text-stone-600']} onClick={() => setMode('move')}>
              動かす
            </button>
            <button type="button" class={[smallButton, 'text-red-600 active:bg-red-50']} onClick={() => setMode('cancel')}>
              やめる
            </button>
          </div>
        </Show>
      </Show>
    </li>
  )
}

// 予定をやめる。この予定から足したまだ買っていない物があれば、一緒に消すかをその場で聞く。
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
          この予定から買い物リストに入れた、まだ買っていない物が{props.openItems}品あります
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
