import { For, Show, createMemo, createSignal, onSettled } from 'solid-js'
import { addDays, formatDay, localToday } from '~/lib/dates'
import { parseIngredientLines } from '~/lib/dishes'
import { client, errorMessage, getRecord, send } from '../api'
import { Boundary } from './Boundary'

const inputClass =
  'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

const QUICK_DAYS = 7

// 「予定に入れる」。日を選び、料理の材料のうち買う物にチェックして、予定と買い物リストに一緒に入れる。
// 料理が決まっていれば(一覧・料理の詳細から開いたとき)料理名の欄は出さない
export function PlanSheet(props: {
  date?: string
  dish?: { name: string; ingredients: string[] }
  onClose: () => void
}) {
  let panel: HTMLDivElement | undefined

  onSettled(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose()
    addEventListener('keydown', onKey)
    panel?.focus()
    return () => removeEventListener('keydown', onKey)
  })

  return (
    <div class="fixed inset-0 z-40 flex items-end justify-center">
      <button
        type="button"
        aria-label="閉じる"
        class="absolute inset-0 bg-stone-900/40"
        onClick={() => props.onClose()}
      />
      <div
        ref={(el) => (panel = el)}
        role="dialog"
        aria-modal="true"
        aria-label="予定に入れる"
        tabindex="-1"
        class="relative max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-stone-50 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 outline-none"
      >
        <div class="mb-2 flex items-center justify-between">
          <h2 class="text-lg font-bold">予定に入れる</h2>
          <button
            type="button"
            class="min-h-11 rounded-lg px-3 text-sm text-stone-500 active:bg-stone-100"
            onClick={() => props.onClose()}
          >
            閉じる
          </button>
        </div>
        <Boundary>
          <PlanForm date={props.date} dish={props.dish} onDone={() => props.onClose()} />
        </Boundary>
      </div>
    </div>
  )
}

function PlanForm(props: {
  date?: string
  dish?: { name: string; ingredients: string[] }
  onDone: () => void
}) {
  const today = localToday()
  const options = createMemo(() => (props.dish ? null : getRecord(undefined)))
  const [date, setDate] = createSignal(() => props.date ?? addDays(today, 1))
  const [name, setName] = createSignal(() => props.dish?.name ?? '')
  const [url, setUrl] = createSignal('')
  const [newIngredients, setNewIngredients] = createSignal('')
  const [note, setNote] = createSignal('')
  // チェックを外した材料。初期値は全部チェック
  const [skipped, setSkipped] = createSignal<string[]>([])
  const [suggestOpen, setSuggestOpen] = createSignal(false)
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const existing = createMemo(() => {
    if (props.dish) return props.dish
    const typed = name().trim()
    return options()?.dishes.find((d) => d.name === typed) ?? null
  })
  // 材料が登録されていない料理(新しい料理を含む)は、ここで材料を書ける
  const writesIngredients = () => (existing()?.ingredients.length ?? 0) === 0
  const ingredients = createMemo(() =>
    writesIngredients() ? parseIngredientLines(newIngredients()) : existing()!.ingredients,
  )
  const suggestions = createMemo(() => {
    const q = name().trim().toLowerCase()
    if (!q || props.dish) return []
    return (options()?.dishes ?? [])
      .filter((d) => d.name.toLowerCase().includes(q) && d.name !== name().trim())
      .slice(0, 6)
  })
  const toBuy = () => ingredients().filter((i) => !skipped().includes(i))
  const quickDays = Array.from({ length: QUICK_DAYS }, (_, i) => addDays(today, i))
  const dayLabel = (d: string) => (d === today ? '今日' : d === addDays(today, 1) ? '明日' : formatDay(d))

  const toggle = (item: string) =>
    setSkipped((prev) => (prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]))

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving() || !name().trim() || !date()) return
    setSaving(true)
    setError(null)
    try {
      await send(() =>
        client.api.plans.$post({
          json: {
            plannedOn: date(),
            name: name().trim(),
            referenceUrl: existing() ? '' : url(),
            ingredients: writesIngredients() ? ingredients() : [],
            note: note(),
            shopping: toBuy(),
          },
        }),
      )
      props.onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form class="flex flex-col gap-4" onSubmit={submit}>
      <Show
        when={!props.dish}
        fallback={<p class="text-xl font-bold" data-plan-dish>{props.dish!.name}</p>}
      >
        <div class="relative flex flex-col gap-1">
          <label for="plan-dish" class="text-sm font-medium text-stone-600">
            料理名
          </label>
          <input
            id="plan-dish"
            required
            autocomplete="off"
            placeholder="例: 回鍋肉"
            class={inputClass}
            value={name()}
            onInput={(e) => {
              setName(e.currentTarget.value)
              setSkipped([])
              setSuggestOpen(true)
            }}
            onFocus={() => setSuggestOpen(true)}
            onBlur={() => setSuggestOpen(false)}
          />
          <Show when={name().trim() && !existing()}>
            <p class="text-xs text-stone-500">新しい料理として一覧にも足します(記録0件)</p>
          </Show>
          <Show when={suggestOpen() && suggestions().length > 0}>
            <ul class="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-lg">
              <For keyed={(item) => item.id} each={suggestions()}>
                {(dish) => (
                  <li>
                    <button
                      type="button"
                      class="flex min-h-11 w-full items-center px-3 py-2.5 text-left active:bg-stone-100"
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setName(dish().name)
                        setSkipped([])
                        setSuggestOpen(false)
                      }}
                    >
                      <span class="truncate">{dish().name}</span>
                    </button>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </div>
        <Show when={name().trim() && !existing()}>
          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium text-stone-600">参考リンク</span>
            <input
              type="url"
              inputmode="url"
              placeholder="https://"
              class={inputClass}
              value={url()}
              onInput={(e) => setUrl(e.currentTarget.value)}
            />
          </label>
        </Show>
      </Show>

      <fieldset class="flex flex-col gap-1">
        <legend class="mb-1 text-sm font-medium text-stone-600">作る日</legend>
        <div class="flex flex-wrap gap-2">
          <For each={quickDays}>
            {(d) => (
              <button
                type="button"
                aria-pressed={date() === d ? 'true' : 'false'}
                class={[
                  'min-h-11 rounded-full border px-3 text-sm',
                  date() === d
                    ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700'
                    : 'border-stone-300 bg-white text-stone-600',
                ]}
                onClick={() => setDate(d)}
              >
                {dayLabel(d)}
              </button>
            )}
          </For>
        </div>
        <input
          type="date"
          aria-label="ほかの日"
          class={[inputClass, 'mt-1']}
          value={date()}
          onInput={(e) => e.currentTarget.value && setDate(e.currentTarget.value)}
        />
      </fieldset>

      <Show when={name().trim() && writesIngredients()}>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium text-stone-600">材料(1行に1つ・料理にも残します)</span>
          <textarea
            rows={3}
            class={inputClass}
            value={newIngredients()}
            onInput={(e) => setNewIngredients(e.currentTarget.value)}
          />
        </label>
      </Show>

      <Show when={ingredients().length > 0}>
        <fieldset class="flex flex-col">
          <legend class="mb-1 text-sm font-medium text-stone-600">
            買い物リストに足す物(家にある物はチェックを外す)
          </legend>
          <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
            <For each={ingredients()}>
              {(item) => (
                <li>
                  <label class="flex min-h-11 items-center gap-3 px-3 py-2">
                    <input
                      type="checkbox"
                      class="size-5 accent-brand-600"
                      checked={!skipped().includes(item)}
                      onChange={() => toggle(item)}
                    />
                    <span class="min-w-0 flex-1 break-words">{item}</span>
                  </label>
                </li>
              )}
            </For>
          </ul>
        </fieldset>
      </Show>

      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">メモ(1行)</span>
        <input
          maxlength={100}
          placeholder="例: 金曜は早く帰る日"
          class={inputClass}
          value={note()}
          onInput={(e) => setNote(e.currentTarget.value)}
        />
      </label>

      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>

      <button
        type="submit"
        disabled={saving() || !name().trim()}
        class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
      >
        {saving()
          ? '入れています…'
          : toBuy().length > 0
            ? `${dayLabel(date())}の予定に入れる(${toBuy().length}品を買い物リストへ)`
            : `${dayLabel(date())}の予定に入れる`}
      </button>
    </form>
  )
}
