import { For, Show, createMemo, createSignal } from 'solid-js'
import { formatDay } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { amountLabel } from '~/lib/ingredients'
import { MULTI_GROUP, type ShoppingGroup, type ShoppingRow, applyMarks, arrangeShopping } from '~/lib/shopping'
import { client, errorMessage, getShopping, send } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { ConfirmButton } from '../components/ConfirmButton'
import { vtName, withViewTransition } from '../motion'
import { online } from '../pwa'
import { markItem, pendingMarks } from '../sync'

const inputClass =
  'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

type Item = ShoppingRow & { pending: boolean }

// 買い物リスト。料理ごとのまとまりと「その他」、印を付けた物は下の「買った物」へ沈む。
// 印はオフラインでも付けられ、端末に貯めてつながったら送る
export function ShoppingPage() {
  const data = createMemo(() => getShopping())
  const shown = createMemo(() => arrangeShopping(applyMarks(data().items, pendingMarks())))
  const left = () => shown().groups.reduce((n, g) => n + g.items.length, 0)
  const waiting = () => pendingMarks().length > 0 && !online()
  const [text, setText] = createSignal('')
  // 手で足す欄は「＋ 品目を足す」を押したときだけ出す(いつも出ていると検索の欄と間違えやすい)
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

  const toggle = (item: Item) => {
    void withViewTransition(() => markItem(item.id, item.checkedAt === null))
  }

  const clearBought = () => send(() => client.api.shopping.checked.$delete())

  return (
    <main class="px-4 pt-4">
      <Title text="買い物" />
      <div class="mb-3 flex items-baseline justify-between">
        <h1 class="text-xl font-bold">買い物</h1>
        <Boundary>
          <p class="text-sm text-stone-500">残り {left()}品</p>
        </Boundary>
      </div>

      <div class="mb-4 flex flex-col gap-2">
        <a
          href="/shopping/new"
          class="flex min-h-12 items-center justify-center rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700"
        >
          献立から買い物リストを作る
        </a>
        <Show
          when={adding()}
          fallback={
            <button
              type="button"
              class="flex min-h-11 items-center self-start rounded-lg px-1 text-sm font-semibold text-brand-600 active:bg-brand-50"
              onClick={() => setAdding(true)}
            >
              ＋ 品目を足す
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
          when={shown().groups.length > 0 || shown().bought.length > 0}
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
                    <For keyed={(item) => item.id} each={group().items}>
                      {(item) => <ItemRow item={item()} waiting={waiting()} onToggle={toggle} />}
                    </For>
                  </ul>
                </section>
              )}
            </For>

            <Show when={shown().bought.length > 0}>
              <section>
                <div class="mb-1 flex items-center justify-between">
                  <h2 class="text-sm font-semibold text-stone-600">買った物 {shown().bought.length}品</h2>
                  <ConfirmButton label="買った物を消す" confirmLabel="消す" onConfirm={clearBought} />
                </div>
                <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-stone-100/60">
                  <For keyed={(item) => item.id} each={shown().bought}>
                    {(item) => <ItemRow item={item()} waiting={waiting()} onToggle={toggle} />}
                  </For>
                </ul>
              </section>
            </Show>
          </div>
        </Show>
      </Boundary>
    </main>
  )
}

// まとまりの見出し。1つの料理のまとまりは、その料理の詳細へ開ける
function GroupHeading(props: { group: ShoppingGroup<Item> }) {
  const source = () => (props.group.key && props.group.key !== MULTI_GROUP ? props.group.items[0]?.sources[0] : undefined)
  return (
    <Show
      when={source()}
      fallback={props.group.key === MULTI_GROUP ? 'いくつかの料理に使う物' : 'その他'}
    >
      {(s) => (
        <a
          href={`/dishes/${encodeURIComponent(s().dishId)}`}
          class="inline-flex min-h-11 items-center gap-2 pr-2 text-brand-700"
          data-group-link
        >
          {dishLabel(s().dishName)}
          <span class="text-xs font-normal text-stone-500">{formatDay(s().plannedOn)}</span>
          <span aria-hidden="true">›</span>
        </a>
      )}
    </Show>
  )
}

function ItemRow(props: { item: Item; waiting: boolean; onToggle: (item: Item) => void }) {
  const checked = () => props.item.checkedAt !== null
  return (
    <li style={{ 'view-transition-name': vtName('item', props.item.id) }} data-item-id={props.item.id}>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked() ? 'true' : 'false'}
        class="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left active:bg-stone-50"
        onClick={() => props.onToggle(props.item)}
      >
        <span
          aria-hidden="true"
          class={[
            'flex size-6 shrink-0 items-center justify-center rounded-md border-2 text-sm font-bold',
            checked() ? 'border-brand-600 bg-brand-600 text-white' : 'border-stone-300 bg-white',
          ]}
        >
          {checked() ? '✓' : ''}
        </span>
        <span class={['min-w-0 flex-1 break-words', checked() ? 'text-stone-400 line-through' : '']}>
          {props.item.text}
          <Show when={props.item.sources.length > 1}>
            <span class="block text-xs text-stone-500 no-underline">
              {props.item.sources.map((s) => dishLabel(s.dishName)).join('・')}
            </span>
          </Show>
        </span>
        <Show when={amountLabel(props.item.amount, props.item.unit)}>
          {(label) => (
            <span class={['shrink-0 tabular-nums', checked() ? 'text-stone-400' : 'font-semibold text-stone-700']}>
              {label()}
            </span>
          )}
        </Show>
        <Show when={props.item.pending && props.waiting}>
          <span class="shrink-0 text-xs text-amber-700">あとで送ります</span>
        </Show>
      </button>
    </li>
  )
}
