import { For, Show, createSignal } from 'solid-js'
import { addDays, formatDay } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { houseToday } from '../house-today'
import { client, errorMessage, send } from '../api'
import { Button } from './Button'
import { ERROR, FIELD, LABEL, toggleChip } from './looks'
import { Sheet } from './Sheet'

const QUICK_DAYS = 7

const dayLabel = (d: string, today: string) =>
  d === today ? `今日 ${formatDay(d)}` : d === addDays(today, 1) ? `明日 ${formatDay(d)}` : formatDay(d)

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

export function PickDay(props: { dishId: string; onDone: (date: string) => void }) {
  const today = houseToday()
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
        <legend class={[LABEL, 'mb-1']}>作る日</legend>
        <div class="flex flex-wrap gap-2">
          <For each={quickDays}>
            {(d) => (
              <button
                type="button"
                aria-pressed={date() === d ? 'true' : 'false'}
                class={toggleChip(date() === d)}
                onClick={() => setDate(d)}
              >
                {dayLabel(d, today)}
              </button>
            )}
          </For>
        </div>
        <label class={[LABEL, 'flex flex-col gap-1']}>
          ほかの日
          <input
            type="date"
            class={[FIELD, 'min-h-11']}
            value={date()}
            onInput={(e) => e.currentTarget.value && setDate(e.currentTarget.value)}
          />
        </label>
      </fieldset>
      <Show when={error()}>{(message) => <p class={[ERROR, 'mt-2']}>{message()}</p>}</Show>
      <Button variant="primary" size="lg" class="mt-4 w-full" disabled={busy()} onClick={() => void submit()}>
        {busy() ? '追加しています…' : `${dayLabel(date(), today)}の献立に追加`}
      </Button>
    </div>
  )
}
