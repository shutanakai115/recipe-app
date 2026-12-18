import { For, Show, createMemo, createSignal } from 'solid-js'
import { formatDay } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { amountLabel } from '~/lib/ingredients'
import {
  MULTI_GROUP,
  type MarkState,
  type ShoppingGroup,
  type ShoppingRange,
  type ShoppingRow,
  arrangeShopping,
  shoppingRows,
  toggledState,
} from '~/lib/shopping'
import { client, errorMessage, getShopping, send } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { ConfirmButton } from '../components/ConfirmButton'
import { Icon } from '../components/Icon'
import { vtName, withViewTransition } from '../motion'
import { online } from '../pwa'
import { setShoppingRange, shoppingRange } from '../shopping-range'
import { markRow, pendingMarks } from '../sync'

const inputClass =
  'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

const ranges: { value: ShoppingRange; label: string }[] = [
  { value: 'week', label: '今週' },
  { value: 'all', label: '全部' },
]

export function ShoppingPage() {
  const data = createMemo(() => getShopping())
  const shown = createMemo(() => arrangeShopping(shoppingRows(data(), pendingMarks(), shoppingRange())))
  const left = () => shown().groups.reduce((n, g) => n + g.items.length, 0)
  const waiting = () => pendingMarks().length > 0 && !online()
  const [text, setText] = createSignal('')
  const [adding, setAdding] = createSignal(false)
  const [sending, setSending] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const add = async (event: SubmitEvent) => {
    event.preventDefault()
    const value = text().trim()
    if (!value || sending()) return
    setSending(true)
    setError(null)
    try {
      await send(() => client.api.shopping.$post({ json: { texts: [value] } }))
      setText('')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSending(false)
    }
  }

  const mark = (row: ShoppingRow, state: MarkState) => {
    void withViewTransition(() => markRow(row.markIds, state))
  }

  const clearBought = () => send(() => client.api.shopping.checked.$delete())

  return (
    <main class="min-h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom))] bg-fridge px-4 pt-4 pb-6">
      <Title text="買い物" />
      <div class="mb-3 flex items-center justify-between gap-2">
        <h1 class="font-display text-[22px]">買い物</h1>
        <div class="flex items-center gap-3">
          <Boundary>
            <p class="text-sm text-stone-500" data-left>
              残り {left()}品
            </p>
          </Boundary>
          <div class="flex shrink-0 rounded-xl bg-stone-200 p-1 text-sm" role="group" aria-label="期間">
            <For each={ranges}>
              {(r) => (
                <button
                  type="button"
                  aria-pressed={shoppingRange() === r.value ? 'true' : 'false'}
                  class={[
                    'min-h-10 rounded-lg px-3',
                    shoppingRange() === r.value ? 'bg-white font-semibold shadow-sm' : 'text-stone-600',
                  ]}
                  onClick={() => setShoppingRange(r.value)}
                >
                  {r.label}
                </button>
              )}
            </For>
          </div>
        </div>
      </div>
      <div
        class="relative mt-5 min-h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom)-7.5rem)] rounded-[3px] border-2 border-ink bg-surface px-4 pt-6 pb-5 shadow-hard"
        data-room-surface
      >
        <span
          aria-hidden="true"
          class="absolute -top-3.5 left-1/2 -ml-3.5 size-7 rounded-full border-[2.5px] border-ink bg-accent"
          data-room-pin
        />
        <p class="mb-3 text-xs text-stone-500">
          {shoppingRange() === 'week' ? '今週(土曜まで)' : '今日から先'}の、まだ作っていない献立の材料です。献立を足すと増え、やめると減ります
        </p>

        <div class="mb-4 flex flex-col gap-2">
          <Show
            when={adding()}
            fallback={
              <button
                type="button"
                class="flex min-h-11 items-center gap-1 self-start rounded-lg px-1 text-sm font-semibold text-brand-600 active:bg-brand-50"
                onClick={() => setAdding(true)}
              >
                <Icon name="plus" class="size-4" />
                品目を足す
              </button>
            }
          >
            <form class="flex gap-2" onSubmit={add}>
              <input
                ref={(el) => queueMicrotask(() => el.focus())}
                aria-label="足す品目"
                placeholder="足す物(例: 牛乳)"
                maxlength={100}
                enterkeyhint="done"
                class={inputClass}
                value={text()}
                onInput={(e) => setText(e.currentTarget.value)}
              />
              <button
                type="submit"
                disabled={sending() || !text().trim()}
                class="min-h-11 shrink-0 rounded-xl bg-brand-600 px-4 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
              >
                足す
              </button>
              <button
                type="button"
                class="min-h-11 shrink-0 rounded-lg px-2 text-sm text-stone-500 active:bg-stone-100"
                onClick={() => {
                  setAdding(false)
                  setText('')
                  setError(null)
                }}
              >
                閉じる
              </button>
            </form>
          </Show>
          <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
        </div>

        <Show when={waiting()}>
          <p role="status" class="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            付けた印 {pendingMarks().length}件は、つながったらあとで送ります
          </p>
        </Show>

        <Boundary>
          <Show
            when={shown().groups.length + shown().bought.length + shown().home.length > 0}
            fallback={<p class="py-10 text-center text-sm text-stone-400">買う物はありません</p>}
          >
            <div class="flex flex-col gap-4">
              <For keyed={(group) => group.key} each={shown().groups}>
                {(group) => (
                  <section>
                    <h2 class="mb-1 text-sm font-semibold text-stone-600">
                      <GroupHeading group={group()} />
                    </h2>
                    <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
                      <For keyed={(row) => row.id} each={group().items}>
                        {(row) => <ItemRow row={row()} waiting={waiting()} onMark={mark} />}
                      </For>
                    </ul>
                  </section>
                )}
              </For>
              <Show when={shown().groups.length === 0}>
                <p class="py-4 text-center text-sm text-stone-400">まだ買っていない物はありません</p>
              </Show>

              <Show when={shown().bought.length > 0}>
                <section>
                  <div class="mb-1 flex items-center justify-between">
                    <h2 class="text-sm font-semibold text-stone-600">買った物 {shown().bought.length}品</h2>
                    <ConfirmButton label="買った物を消す" confirmLabel="消す" onConfirm={clearBought} />
                  </div>
                  <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-stone-100/60">
                    <For keyed={(row) => row.id} each={shown().bought}>
                      {(row) => <ItemRow row={row()} waiting={waiting()} onMark={mark} />}
                    </For>
                  </ul>
                </section>
              </Show>

              <Show when={shown().home.length > 0}>
                <details class="rounded-xl border border-stone-200 bg-white" data-home-items>
                  <summary class="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-3 text-sm font-semibold text-stone-600">
                    <span>家にある物 {shown().home.length}品</span>
                    <Icon name="chevronDown" class="size-4 text-stone-400" />
                  </summary>
                  <ul class="divide-y divide-stone-200 border-t border-stone-200">
                    <For keyed={(row) => row.id} each={shown().home}>
                      {(row) => <ItemRow row={row()} waiting={waiting()} onMark={mark} />}
                    </For>
                  </ul>
                </details>
              </Show>
            </div>
          </Show>
        </Boundary>
      </div>
    </main>
  )
}

function GroupHeading(props: { group: ShoppingGroup<ShoppingRow> }) {
  return (
    <Show
      when={props.group.key && props.group.key !== MULTI_GROUP ? props.group : null}
      fallback={props.group.key === MULTI_GROUP ? 'いくつかの料理に使う物' : 'その他'}
    >
      {(g) => (
        <a
          href={`/dishes/${encodeURIComponent(g().dishId ?? '')}`}
          class="inline-flex min-h-11 items-center gap-2 pr-2 text-brand-700"
          data-group-link
        >
          {dishLabel(g().dishName ?? '')}
          <span class="text-xs font-normal text-stone-500">{formatDay(g().plannedOn ?? '')}</span>
          <Icon name="chevronRight" class="size-4" />
        </a>
      )}
    </Show>
  )
}

function ItemRow(props: { row: ShoppingRow; waiting: boolean; onMark: (row: ShoppingRow, state: MarkState) => void }) {
  const done = () => props.row.state !== 'need'
  return (
    <li
      class="flex items-stretch"
      style={{ 'view-transition-name': vtName('item', props.row.id) }}
      data-row={props.row.id}
      data-state={props.row.state}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={props.row.state === 'bought' ? 'true' : 'false'}
        class="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left active:bg-stone-50"
        onClick={() => props.onMark(props.row, toggledState(props.row))}
      >
        <span
          aria-hidden="true"
          class={[
            'flex size-6 shrink-0 items-center justify-center rounded-md border-2',
            props.row.state === 'bought' ? 'border-brand-600 bg-brand-600 text-white' : 'border-stone-300 bg-white',
          ]}
        >
          <Show when={props.row.state === 'bought'}>
            <Icon name="check" class="size-4" />
          </Show>
        </span>
        <span class={['min-w-0 flex-1 break-words', props.row.state === 'bought' ? 'text-stone-400 line-through' : '']}>
          {props.row.name}
          <Show when={props.row.sources.length > 1 || (done() && props.row.sources.length > 0)}>
            <span class="block text-xs text-stone-500 no-underline">
              {[...new Set(props.row.sources.map((s) => dishLabel(s.dishName)))].join('・')}の分
            </span>
          </Show>
        </span>
        <Show when={amountLabel(props.row.amount, props.row.unit)}>
          {(label) => (
            <span class={['shrink-0 tabular-nums', done() ? 'text-stone-400' : 'font-semibold text-stone-700']}>
              {label()}
            </span>
          )}
        </Show>
        <Show when={props.row.pending && props.waiting}>
          <span class="shrink-0 text-xs text-amber-700">あとで送ります</span>
        </Show>
      </button>
      <Show
        when={props.row.state === 'need'}
        fallback={
          <Show when={props.row.state === 'home'}>
            <button
              type="button"
              class="flex min-h-12 shrink-0 items-center gap-1 px-3 text-sm font-semibold text-brand-600 active:bg-brand-50"
              onClick={() => props.onMark(props.row, null)}
            >
              <Icon name="undo" class="size-4" />
              戻す
            </button>
          </Show>
        }
      >
        <button
          type="button"
          aria-label={`${props.row.name}は家にある`}
          class="flex min-h-12 shrink-0 items-center gap-1 border-l border-stone-100 px-3 text-sm text-stone-500 active:bg-stone-50"
          onClick={() => props.onMark(props.row, 'home')}
        >
          <Icon name="home" class="size-4" />
          家にある
        </button>
      </Show>
    </li>
  )
}
