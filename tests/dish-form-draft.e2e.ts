import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

const NAME_FIELD = '料理名(リンクがあれば、あとでもよい)'

test('打ちかけの料理名は、シートを閉じて開き直しても残っている', { session: 'owner' }, async ({ app, screen }) => {
  const sheet = screen.getByRole('dialog', '料理を登録')
  await app.open('/dishes')
  await screen.getByRole('button', '料理を登録').tap()
  await sheet.getByRole('button', 'クリア').tap()
  await sheet.getByRole('textbox', NAME_FIELD).fill('打ちかけの豚こま')
  await app.screenshot('01-typed-name')
  await sheet.getByRole('button', '閉じる').tap()
  await sheet.waitFor({ state: 'hidden' })

  await screen.getByRole('button', '料理を登録').tap()

  await expect(sheet.getByRole('textbox', NAME_FIELD)).toHaveValue('打ちかけの豚こま')
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toBeInViewport({ ratio: 1 })
  await app.screenshot('02-reopened-shows-name')
})

test('打ちかけの料理名は、ページを読み込み直しても残っている', { session: 'owner' }, async ({ app, screen, browser }) => {
  const sheet = screen.getByRole('dialog', '料理を登録')
  await app.open('/dishes')
  await screen.getByRole('button', '料理を登録').tap()
  await sheet.getByRole('button', 'クリア').tap()
  await sheet.getByRole('textbox', NAME_FIELD).fill('読み込み直す前の親子丼')
  await sheet.getByRole('button', '閉じる').tap()
  await sheet.waitFor({ state: 'hidden' })

  await browser.reload()
  await screen.getByRole('button', '料理を登録').tap()

  await expect(sheet.getByRole('textbox', NAME_FIELD)).toHaveValue('読み込み直す前の親子丼')
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toBeInViewport({ ratio: 1 })
  await app.screenshot('03-after-reload-shows-name')
})

test('「クリア」で欄が空になり、開き直しても空のまま', { session: 'owner' }, async ({ app, screen }) => {
  const sheet = screen.getByRole('dialog', '料理を登録')
  await app.open('/dishes')
  await screen.getByRole('button', '料理を登録').tap()
  await sheet.getByRole('textbox', NAME_FIELD).fill('消す予定の料理')
  await sheet.getByRole('textbox', '作り方').fill('メモ')

  await sheet.getByRole('button', 'クリア').tap()
  await sheet.getByRole('button', '閉じる').tap()
  await sheet.waitFor({ state: 'hidden' })
  await screen.getByRole('button', '料理を登録').tap()

  await expect(sheet.getByRole('textbox', NAME_FIELD)).toHaveValue('')
  await expect(sheet.getByRole('textbox', '作り方')).toHaveValue('')
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toBeInViewport({ ratio: 1 })
  await app.screenshot('04-reopened-after-clear-empty')
})

test('登録したあとに開くと、空の欄から始まる', { session: 'owner' }, async ({ app, screen }) => {
  const sheet = screen.getByRole('dialog', '料理を登録')
  await app.open('/dishes')
  await screen.getByRole('button', '料理を登録').tap()
  await sheet.getByRole('button', 'クリア').tap()
  await sheet.getByRole('textbox', NAME_FIELD).fill(`下書きから登録 ${Date.now()}`)
  await sheet.getByRole('button', '登録する').tap()
  await sheet.getByText(/を登録しました$/).waitFor()
  await sheet.getByRole('button', '閉じる').tap()
  await sheet.waitFor({ state: 'hidden' })

  await screen.getByRole('button', '料理を登録').tap()

  await expect(sheet.getByRole('textbox', NAME_FIELD)).toHaveValue('')
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toBeInViewport({ ratio: 1 })
  await app.screenshot('05-after-register-empty')
})
