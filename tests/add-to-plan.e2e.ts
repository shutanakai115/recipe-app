import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

const isoDay = (offset: number) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const shortDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  const week = '日月火水木金土'[new Date(y!, m! - 1, d!).getDay()]
  return `${m}/${d}(${week})`
}

test('下の＋で調理台に寄って献立に追加のシートが開き、閉じると元の画面のまま戻る', { session: 'owner' }, async ({ app, screen, browser }) => {
  const sheet = screen.getByRole('dialog', '献立に追加')
  await app.open('/shopping')
  await screen.getByRole('heading', '買い物').waitFor()

  await screen.getByRole('navigation').getByRole('button', '献立に追加').tap()

  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('group', '作る日').getByRole('button', /^今日/)).toHaveAttribute('aria-pressed', 'true')
  await app.screenshot('01-plus-opens-sheet-at-counter')
  await sheet.getByRole('button', '閉じる').tap()

  await expect(sheet).toBeHidden()
  await expect(browser).toHaveURL('/shopping')
  await expect(screen.getByRole('heading', '買い物')).toBeVisible()
  await app.screenshot('02-back-on-shopping')
})

test('予定で選んだ日から＋で新しい名前を足すと、その日の献立に入り、知らせが出て予定のまま', { session: 'owner' }, async ({ app, screen, browser }) => {
  const day = isoDay(3)
  const name = `試しのおでん ${Date.now()}`
  const sheet = screen.getByRole('dialog', '献立に追加')
  await app.open(`/?day=${day}`)
  await screen.getByRole('main').getByRole('button', /献立に追加/).waitFor()

  await screen.getByRole('navigation').getByRole('button', '献立に追加').tap()
  await expect(sheet.getByRole('group', '作る日').getByRole('button', shortDay(day))).toHaveAttribute('aria-pressed', 'true')
  await sheet.getByRole('button', '昼食').tap()
  await sheet.getByRole('searchbox', '料理をさがす').fill(name)
  await sheet.getByRole('button', `「${name}」を新しい料理として追加`).tap()

  await expect(screen.getByRole('status').filter({ hasText: `「${name}」を${shortDay(day)}の昼食に追加しました` })).toBeVisible()
  await expect(sheet).toBeHidden()
  await expect(browser).toHaveURL(`/?day=${day}`)
  await expect(screen.getByRole('region', '昼食').getByText(name)).toBeVisible()
  await app.screenshot('03-added-from-plan-day')

  await app.open('/dishes')
  await expect(screen.getByRole('main').getByText(name)).toBeVisible()
})
