import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

test('シートは「閉じる」でも、下に引いても閉じる', { session: 'owner' }, async ({ app, screen }) => {
  await app.open('/')
  const sheet = screen.getByRole('dialog', /の献立に追加$/)

  await screen.getByRole('button', /献立に追加/).first().tap()
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', '閉じる').tap()
  await expect(sheet).toBeHidden()

  await screen.getByRole('button', /献立に追加/).first().tap()
  await expect(sheet).toBeVisible()
  await sheet.getByRole('heading', /の献立に追加$/).dragTo(sheet.getByRole('heading', '全部の料理'))
  await expect(sheet).toBeHidden()
})

test('月のカレンダーで空いている日を押すと、その日の献立に追加のシートが開く', { session: 'owner' }, async ({ app, screen }) => {
  const now = new Date()
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  const month = next.getMonth() + 1
  await app.open(`/?view=month&day=${next.getFullYear()}-${String(month).padStart(2, '0')}-01`)
  await screen.getByRole('gridcell', new RegExp(`^${month}/28\\(.\\)$`)).tap()
  await expect(screen.getByRole('dialog', new RegExp(`^${month}/28\\(.\\)の献立に追加$`))).toBeVisible()
})
