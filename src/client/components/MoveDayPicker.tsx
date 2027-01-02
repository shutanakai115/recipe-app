import { createSignal } from 'solid-js'
import { type CalendarView, shiftMonth } from '~/lib/calendar'
import { addDays } from '~/lib/dates'
import { houseToday } from '../house-today'
import { Calendar } from './Calendar'

export const firstMoveDay = (from: string, today: string) => addDays(from < today ? today : from, 1)

export function MoveDayPicker(props: { value: string; onChange: (day: string) => void }) {
  const today = houseToday()
  const [view, setView] = createSignal<CalendarView>('month')
  const pick = (day: string) => props.onChange(day < today ? today : day)
  return (
    <div data-move-day-picker>
      <Calendar
        day={props.value}
        today={today}
        view={view()}
        minDay={today}
        onSelect={pick}
        onView={setView}
        onFlip={(dir) => pick(view() === 'week' ? addDays(props.value, dir * 7) : shiftMonth(props.value, dir, today))}
      />
    </div>
  )
}
