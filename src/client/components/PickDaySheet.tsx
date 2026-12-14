import { For, Show, createSignal } from 'solid-js'
import { addDays, formatDay, localToday } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { client, errorMessage, send } from '../api'
import { Sheet } from './Sheet'

const QUICK_DAYS = 7

const dayLabel = (d: string, today: string) =>
  d === today ? `今日 ${formatDay(d)}` : d === addDays(today, 1) ? `明日 ${formatDay(d)}` : formatDay(d)

// 料理が決まっていて、日を選んで献立に追加する(料理の一覧・詳細)。人数は家の人数で入り、あとで変えられる
export function PickDaySheet(props: {
  dishId: string
  dishName: string
  onClose: () => void
}) {
  return (
    <Sheet title={`${dishLabel(props.dishName)}を献立に追加`} onClose={props.onClose}>
      <PickDay dishId={props.dishId} onDone={props.onClose} />
    </Sheet>
  )
}

// 日を選んで献立に追加する中身。料理の登録のあとはシートを重ねずにこれをその場に出す
export function PickDay(props: { dishId: string; onDone: (date: string) => void }) {
  const today = localToday()
  const quickDays = Array.from({ length: QUICK_DAYS }, (_, i) => addDays(today, i))
  const [date, setDate] = createSignal(today)
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const submit = async () => {
    if (busy()) return
    setBusy(true)
    setError(null)
    try {
      await send(() => client.api.plans.$post({ json: { plannedOn: date(), dishId: props.dishId } }))
      props.onDone(date())
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <div>
      <fieldset class="flex flex-col gap-2">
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
                {dayLabel(d, today)}
              </button>
            )}
          </For>
        </div>
        <label class="flex flex-col gap-1 text-sm text-stone-600">
          ほかの日
          <input
            type="date"
            class="min-h-11 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-base"
            value={date()}
            onInput={(e) => e.currentTarget.value && setDate(e.currentTarget.value)}
          />
        </label>
      </fieldset>
      <Show when={error()}>{(message) => <p class="mt-2 text-sm text-red-600">{message()}</p>}</Show>
      <button
        type="button"
        disabled={busy()}
        class="mt-4 min-h-12 w-full rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
        onClick={() => void submit()}
      >
        {busy() ? '追加しています…' : `${dayLabel(date(), today)}の献立に追加`}
      </button>
    </div>
  )
}
