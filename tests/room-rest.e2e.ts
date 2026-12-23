import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

test('右下のシェフを押すと部屋まで引いて止まり、物を押すとその画面へ、タブを押すとその画面へ寄る', { session: 'owner' }, async ({ app, screen, browser }) => {
  const chef = screen.getByRole('button', 'シェフの部屋を見る')
  const shelf = screen.getByRole('button', '本棚(料理)')
  await app.open('/')
  await chef.waitFor()

  await chef.tap()
  await expect(shelf).toBeVisible()
  await expect(screen.getByRole('navigation').getByRole('link', '設定')).toBeVisible()
  await app.screenshot('01-room-resting')

  await shelf.tap()
  await expect(browser).toHaveURL('/dishes')
  await expect(screen.getByRole('heading', '料理の一覧')).toBeVisible()
  await expect(chef).toBeVisible()

  await chef.tap()
  await expect(shelf).toBeVisible()
  await screen.getByRole('navigation').getByRole('link', '設定').tap()
  await expect(browser).toHaveURL('/settings')
  await expect(shelf).toBeHidden()
  await app.screenshot('02-tab-to-settings')
})

test('部屋で調理台を押すと献立に追加のシートが開き、閉じると部屋に戻る', { session: 'owner' }, async ({ app, screen, browser }) => {
  const chef = screen.getByRole('button', 'シェフの部屋を見る')
  const counter = screen.getByRole('button', '調理台(献立に追加)')
  const sheet = screen.getByRole('dialog', '献立に追加')
  await app.open('/shopping')
  await chef.tap()

  await counter.tap()
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', '閉じる').tap()

  await expect(sheet).toBeHidden()
  await expect(counter).toBeVisible()
  await expect(browser).toHaveURL('/shopping')
  await app.screenshot('03-back-in-room')
})
