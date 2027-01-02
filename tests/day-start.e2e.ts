import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { addDays, formatDay } from '../src/lib/dates'
import { DEFAULT_DAY_START, localToday } from '../src/lib/today'

test.describe('1日の始まり', () => {
  const evening = localToday(DEFAULT_DAY_START)
  const halfPastMidnight = new Date(`${addDays(evening, 1)}T00:30:00`)
  const label = '1日の始まり'

  test.beforeEach(async ({ browser }) => {
    await browser.clock.setFixedTime(halfPastMidnight)
  })

  test.afterEach(async ({ app, screen }) => {
    await app.open('/settings')
    await screen.getByLabel(label).selectOption(`${DEFAULT_DAY_START}時`)
    await screen.getByText(`1日の始まりを${DEFAULT_DAY_START}時にしました`).waitFor()
  })

  test('決めていなければ、0時半の「今日」はまだ前の日', { session: 'owner' }, async ({ app, screen }) => {
    await app.open('/')

    await expect(screen.getByRole('heading', `今日 ${formatDay(evening)}`)).toBeVisible()
  })

  test('0時にすると、0時半の「今日」は次の日になる', { session: 'owner' }, async ({ app, screen }) => {
    await app.open('/settings')
    await screen.getByLabel(label).selectOption('0時')
    await screen.getByText('1日の始まりを0時にしました').waitFor()
    await app.open('/')

    await expect(screen.getByRole('heading', `今日 ${formatDay(addDays(evening, 1))}`)).toBeVisible()
  })
})
