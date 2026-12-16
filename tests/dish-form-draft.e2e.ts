import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

const NAME_FIELD = '料理名(リンクがあれば、あとでもよい)'
const EDIT_URL = '/dishes/d_demo_10/edit'

test('打ちかけの料理名は、シートを閉じて開き直しても「前の続きです」として残っている', { session: 'owner' }, async ({ app, screen }) => {
  const sheet = screen.getByRole('dialog', '料理を登録')
  await app.open('/dishes')
  await screen.getByRole('button', '料理を登録').tap()
  await sheet.getByRole('textbox', NAME_FIELD).fill('打ちかけの豚こま')
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toBeInViewport({ ratio: 1 })
  await app.screenshot('01-typed-name')
  await sheet.getByRole('button', '閉じる').tap()
  await sheet.waitFor({ state: 'hidden' })

  await screen.getByRole('button', '料理を登録').tap()

  await expect(sheet.getByText('前の続きです')).toBeVisible()
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toHaveValue('打ちかけの豚こま')
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toBeInViewport({ ratio: 1 })
  await app.screenshot('02-reopened-shows-name')
})

test('打ちかけの料理名は、ページを読み込み直しても残っている', { session: 'owner' }, async ({ app, screen, browser }) => {
  const sheet = screen.getByRole('dialog', '料理を登録')
  await app.open('/dishes')
  await screen.getByRole('button', '料理を登録').tap()
  await sheet.getByRole('textbox', NAME_FIELD).fill('読み込み直す前の親子丼')
  await sheet.getByRole('button', '閉じる').tap()
  await sheet.waitFor({ state: 'hidden' })

  await browser.reload()
  await screen.getByRole('button', '料理を登録').tap()

  await expect(sheet.getByText('前の続きです')).toBeVisible()
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toHaveValue('読み込み直す前の親子丼')
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toBeInViewport({ ratio: 1 })
  await app.screenshot('03-after-reload-shows-name')
})

test('「前の続きです」の「クリア」で欄が空になって帯が消え、開き直しても空のまま', { session: 'owner' }, async ({ app, screen }) => {
  const sheet = screen.getByRole('dialog', '料理を登録')
  await app.open('/dishes')
  await screen.getByRole('button', '料理を登録').tap()
  await sheet.getByRole('textbox', NAME_FIELD).fill('消す予定の料理')
  await sheet.getByRole('textbox', '作り方').fill('メモ')
  await sheet.getByRole('button', '閉じる').tap()
  await sheet.waitFor({ state: 'hidden' })
  await screen.getByRole('button', '料理を登録').tap()

  await sheet.getByRole('button', 'クリア').tap()
  await sheet.getByText('前の続きです').waitFor({ state: 'hidden' })
  await sheet.getByRole('button', '閉じる').tap()
  await sheet.waitFor({ state: 'hidden' })
  await screen.getByRole('button', '料理を登録').tap()

  await expect(sheet.getByRole('textbox', NAME_FIELD)).toHaveValue('')
  await expect(sheet.getByRole('textbox', '作り方')).toHaveValue('')
  await expect(sheet.getByText('前の続きです')).toHaveCount(0)
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toBeInViewport({ ratio: 1 })
  await app.screenshot('04-reopened-after-clear-empty')
})

test('登録したあとに開くと、空の欄から始まる', { session: 'owner' }, async ({ app, screen }) => {
  const sheet = screen.getByRole('dialog', '料理を登録')
  await app.open('/dishes')
  await screen.getByRole('button', '料理を登録').tap()
  await sheet.getByRole('textbox', NAME_FIELD).fill(`下書きから登録 ${Date.now()}`)
  await sheet.getByRole('button', '登録する').tap()
  await sheet.getByText(/を登録しました$/).waitFor()
  await sheet.getByRole('button', '閉じる').tap()
  await sheet.waitFor({ state: 'hidden' })

  await screen.getByRole('button', '料理を登録').tap()

  await expect(sheet.getByRole('textbox', NAME_FIELD)).toHaveValue('')
  await expect(sheet.getByText('前の続きです')).toHaveCount(0)
  await expect(sheet.getByRole('textbox', NAME_FIELD)).toBeInViewport({ ratio: 1 })
  await app.screenshot('05-after-register-empty')
})

test('何も打たずに閉じて開き直した欄には、「前の続きです」も「クリア」も出ない', { session: 'owner' }, async ({ app, screen }) => {
  const sheet = screen.getByRole('dialog', '料理を登録')
  await app.open('/dishes')
  await screen.getByRole('button', '料理を登録').tap()
  await sheet.getByRole('textbox', NAME_FIELD).waitFor()
  await sheet.getByRole('button', '閉じる').tap()
  await sheet.waitFor({ state: 'hidden' })

  await screen.getByRole('button', '料理を登録').tap()

  await expect(sheet.getByRole('textbox', NAME_FIELD)).toBeInViewport({ ratio: 1 })
  await expect(sheet.getByText('前の続きです')).toHaveCount(0)
  await expect(sheet.getByRole('button', 'クリア')).toHaveCount(0)
  await app.screenshot('11-fresh-form-no-band')
})

test('料理名を変えて「もどる」を押すと確かめが出て、「編集を続ける」なら編集画面に残る', { session: 'owner' }, async ({ app, screen, browser }) => {
  const confirm = screen.getByRole('alertdialog', '変更を保存していません')
  await app.open(EDIT_URL)
  await screen.getByRole('textbox', NAME_FIELD).fill('回鍋肉(味噌多め)')

  await screen.getByRole('link', 'もどる').tap()
  await confirm.waitFor()
  await app.screenshot('06-leave-confirmation')
  await confirm.getByRole('button', '編集を続ける').tap()

  await expect(confirm).toBeHidden()
  await expect(browser).toHaveURL(EDIT_URL)
  await expect(screen.getByRole('textbox', NAME_FIELD)).toHaveValue('回鍋肉(味噌多め)')
  await app.screenshot('07-kept-editing')
})

test('料理名を変えて「もどる」から「変更を捨てて戻る」を押すと、保存せずに料理の画面に戻る', { session: 'owner' }, async ({ app, screen, browser }) => {
  const confirm = screen.getByRole('alertdialog', '変更を保存していません')
  await app.open(EDIT_URL)
  await screen.getByRole('textbox', NAME_FIELD).fill('回鍋肉(捨てる変更)')
  await screen.getByRole('link', 'もどる').tap()

  await confirm.getByRole('button', '変更を捨てて戻る').tap()

  await expect(browser).toHaveURL('/dishes/d_demo_10')
  await expect(screen.getByRole('heading', '回鍋肉')).toBeVisible()
  await app.screenshot('08-discarded-and-left')
})

test('何も変えずに「もどる」を押すと、聞かずに料理の画面に戻る', { session: 'owner' }, async ({ app, screen, browser }) => {
  await app.open(EDIT_URL)
  await screen.getByRole('textbox', NAME_FIELD).waitFor()

  await screen.getByRole('link', 'もどる').tap()

  await expect(browser).toHaveURL('/dishes/d_demo_10')
  await expect(screen.getByRole('alertdialog')).toHaveCount(0)
  await app.screenshot('09-unchanged-left-without-asking')
})

test('料理名を変えてブラウザの戻る(端からのスワイプ)をしても確かめが出て、編集画面に残る', { session: 'owner' }, async ({ app, screen, browser }) => {
  await app.open('/dishes/d_demo_10')
  await screen.getByRole('link', '編集').tap()
  await screen.getByRole('textbox', NAME_FIELD).fill('回鍋肉(戻るで聞く)')

  await browser.evaluate(() => {
    history.back()
    return null
  })

  await expect(screen.getByRole('alertdialog', '変更を保存していません')).toBeVisible()
  await expect(browser).toHaveURL(EDIT_URL)
  await app.screenshot('10-browser-back-asks')
})
