import { createSignal } from 'solid-js'
import { type CalendarView, shiftMonth } from '~/lib/calendar'
import { addDays, localToday } from '~/lib/dates'
import { Calendar } from './Calendar'

// ずらす日の初め。次の日(今日までの予定なら明日)
export const firstMoveDay = (from: string, today: string) => addDays(from < today ? today : from, 1)

// 予定を別の日にずらすときの日の選び方。トップと同じカレンダーで、その日の献立を見ながら今日からの日を選ぶ
export function MoveDayPicker(props: { from: string; value: string; onChange: (day: string) => void }) {
  const today = localToday()
  const [view, setView] = createSignal<CalendarView>('month')
  const pick = (day: string) => props.onChange(day < today ? today : day)
  return (
    <div data-move-day-picker>
      <Calendar
        day={props.value}
        today={today}
        view={view()}
        onSelect={(day) => pick(day)}
        onView={setView}
        onFlip={(dir) => pick(view() === 'week' ? addDays(props.value, dir * 7) : shiftMonth(props.value, dir, today))}
      />
    </div>
  )
}
