import { test as base } from '@e2e-dev/web'
import { expect } from 'e2e'
import { addDays } from '../src/lib/dates'
import { DEFAULT_DAY_START, localToday } from '../src/lib/today'

const PHOTO = 'public/room/phone.webp'
const today = localToday(DEFAULT_DAY_START)

type Entry = { name: string; photo?: boolean }

const test = base.extend<{ addSnack: (entry: Entry) => Promise<void> }>({
  addSnack: async ({ app, screen, browser }, use) => {
    await use(async ({ name, photo }) => {
      const sheet = screen.getByRole('dialog', '今日の献立に追加')
      await app.open('/')
      await screen.getByRole('main').getByRole('button', /献立に追加/).tap()
      await sheet.getByLabel('料理名').fill(name)
      await sheet.getByRole('button', '間食').tap()
      if (photo) await browser.locator('[role=dialog] input[type=file]').setInputFiles(PHOTO)
      await sheet.getByRole('button', photo ? '作った！' : 'これから作る').tap()
      await sheet.waitFor({ state: 'hidden' })
    })
  },
})

test.describe('今日の献立に追加', { session: 'owner' }, () => {
  test('名前だけで入れると、これから作る予定になる', async ({ screen, addSnack }) => {
    const name = `焼きそば ${Date.now()}`

    await addSnack({ name })

    const card = screen.getByRole('region', '間食').getByRole('article').filter({ hasText: name })
    await expect(card.getByRole('button', '材料とレシピ')).toBeVisible()
  })

  test('写真を付けると「作った！」になり、写真つきの記録が残る', async ({ screen, addSnack }) => {
    const name = `写真の焼きそば ${Date.now()}`

    await addSnack({ name, photo: true })

    await expect(screen.getByRole('region', '間食').getByRole('button', `${name}の写真を大きく見る`)).toBeVisible()
  })

  test('B-016: 予定にある料理を「作った！」で入れると、2つに増えずに「作った」になる', async ({ screen, addSnack }) => {
    const name = `朝に決めた焼きそば ${Date.now()}`
    await addSnack({ name })

    await addSnack({ name, photo: true })

    const card = screen.getByRole('region', '間食').getByRole('article').filter({ hasText: name })
    await expect(card).toHaveCount(1)
    await expect(card.getByText('作った', { exact: true })).toBeVisible()
  })

  test('「作った！」のあとに残っている予定も、いただきますで「作った」にできる', async ({ screen, addSnack }) => {
    const left = `残った予定 ${Date.now()}`
    const snack = screen.getByRole('region', '間食')
    await addSnack({ name: `先に作った ${Date.now()}`, photo: true })
    await addSnack({ name: left })

    await snack.getByRole('button', '間食をいただきます').tap()
    await screen.getByRole('dialog').getByRole('button', 'いただきます').last().tap()

    await expect(snack.getByRole('article').filter({ hasText: left }).getByText('作った', { exact: true })).toBeVisible()
  })

  test('時間は時計に合わせて選ばれ、0時半は夜食', async ({ app, screen, browser }) => {
    await browser.clock.setFixedTime(new Date(`${addDays(today, 1)}T00:30:00`))
    await app.open('/')
    await screen.getByRole('main').getByRole('button', /献立に追加/).tap()

    await expect(screen.getByRole('dialog', '今日の献立に追加').getByRole('button', '夜食')).toHaveAttribute('aria-pressed', 'true')
  })

  test('明日の献立に追加には、写真の欄が無い', async ({ app, screen }) => {
    await app.open(`/?day=${addDays(today, 1)}`)
    await screen.getByRole('main').getByRole('button', /献立に追加/).tap()
    const sheet = screen.getByRole('dialog', /の献立に追加$/)
    await sheet.getByLabel('料理をさがす').first().waitFor()

    await expect(sheet.getByText('できあがりの写真')).toHaveCount(0)
  })
})
