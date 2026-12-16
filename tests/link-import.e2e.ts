import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

const REEL = 'https://www.instagram.com/cook.taro_1/reel/C2wF2c7O4lQ/'
const POST = 'https://www.instagram.com/p/C0jOLXxuNT8/'
const COOKPAD = 'https://cookpad.com/jp/recipes/25653415'
const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

test('コピーしたインスタのリンクで登録し、同じリンクをもう一度貼ると登録済みと出る', { session: 'owner' }, async ({ app, screen, browser }) => {
  const clip = (text: string) =>
    browser.evaluate((t: string) => {
      Object.defineProperty(navigator.clipboard, 'readText', { configurable: true, value: async () => t })
      return null
    return null
    }, text)

  await browser.route({ method: 'POST', url: '**/api/import' }, async (route) => {
    await route.fulfill({ json: { ok: true, draft: null } })
  })
  await app.open('/dishes')
  await clip(`${REEL}?igsh=MWZ4dHd5b2x4eHh6cQ==&utm_source=ig_web_copy_link`)
  await screen.getByRole('button', '料理を登録').tap()
  await app.screenshot('01-sheet-open')
  await screen.getByRole('button', 'コピーしたリンクで登録').tap()
  await expect(screen.getByRole('textbox', '参考リンク')).toHaveValue(REEL)
  await expect(screen.getByRole('dialog', '料理を登録').getByText('Instagram リール')).toBeVisible()
  await expect(screen.getByText(/このリンクからは料理名や写真を読めませんでした/)).toBeVisible({ timeout: 15000 })
  await app.screenshot('02-pasted-reel-nothing-read')
  await screen.getByRole('button', '登録する').tap()
  await screen.getByRole('button', 'あとで').tap()
  await browser.waitForURL(/\/dishes\/.+/)
  const savedUrl = await browser.url()

  await app.open('/dishes')
  await clip(`${REEL}?igsh=another`)
  await screen.getByRole('button', '料理を登録').tap()
  await screen.getByRole('button', 'コピーしたリンクで登録').tap()
  const note = screen.getByRole('link', 'もう登録してあります: 名前なし')
  await expect(note).toBeVisible({ timeout: 15000 })
  await app.screenshot('03-already-registered')
  await note.tap()
  await expect(browser).toHaveURL(savedUrl)
  await app.screenshot('04-opened-registered-dish')
})

test('読めた下書きは空の欄にだけ入る', { session: 'owner' }, async ({ app, screen, browser }) => {
  await browser.route({ method: 'POST', url: '**/api/import' }, async (route) => {
    await route.fulfill({
      json: {
        ok: true,
        draft: {
          name: '【やみつき豚こま】',
          referenceUrl: POST,
          tagIds: [],
          servings: null,
          ingredients: [],
          memo: '【やみつき豚こま】#簡単レシピ\n材料(2人分)\n豚こま 200g',
          imageUrl: null,
        },
      },
    })
  })
  await app.open('/dishes')
  await browser.evaluate((t: string) => {
    Object.defineProperty(navigator.clipboard, 'readText', { configurable: true, value: async () => t })
    return null
  }, `${POST}?igsh=abc`)
  await screen.getByRole('button', '料理を登録').tap()
  await screen.getByRole('textbox', '料理名(リンクがあれば、あとでもよい)').fill('わたしの豚こま')
  await screen.getByRole('button', 'コピーしたリンクで登録').tap()
  await expect(screen.getByText('リンクから作り方を入れました。写真・材料はこのページから読めませんでした')).toBeVisible({
    timeout: 15000,
  })
  await expect(screen.getByRole('textbox', '料理名(リンクがあれば、あとでもよい)')).toHaveValue('わたしの豚こま')
  await expect(screen.getByRole('textbox', '作り方')).toHaveValue('【やみつき豚こま】#簡単レシピ\n材料(2人分)\n豚こま 200g')
  await app.screenshot('05-draft-fills-empty-fields-only')
})

test('クックパッドの Recipe の無いレシピは、料理名と写真を入れ、材料と作り方が読めなかったと言う', { session: 'owner' }, async ({ app, screen, browser }) => {
  await browser.route({ method: 'POST', url: '**/api/import' }, async (route) => {
    await route.fulfill({
      json: {
        ok: true,
        draft: {
          name: 'レンジで簡単！プロ級白だしカルボナーラ',
          referenceUrl: COOKPAD,
          tagIds: [],
          servings: null,
          ingredients: [],
          memo: null,
          imageUrl: 'https://og-image.cookpad.com/global/jp/recipe/25653415?t=1795233187',
          missingReason: 'cookpad-without-recipe',
        },
      },
    })
  })
  await browser.route({ method: 'POST', url: '**/api/import/image' }, async (route) => {
    await route.fulfill({ body: ONE_PIXEL_PNG, contentType: 'image/png' })
  })
  await app.open('/dishes')
  await browser.evaluate((t: string) => {
    Object.defineProperty(navigator.clipboard, 'readText', { configurable: true, value: async () => t })
    return null
  }, `${COOKPAD}?utm_source=share`)
  await screen.getByRole('button', '料理を登録').tap()
  await screen.getByRole('button', 'コピーしたリンクで登録').tap()
  await expect(
    screen.getByText(
      'リンクから料理名・写真を入れました。材料・作り方はこのページから読めませんでした。クックパッドのプレミアムのレシピなら、材料と作り方は会員にしか見えません',
    ),
  ).toBeVisible({ timeout: 15000 })
  await expect(screen.getByRole('textbox', '料理名(リンクがあれば、あとでもよい)')).toHaveValue('レンジで簡単！プロ級白だしカルボナーラ')
  await expect(screen.getByRole('img', '料理の写真')).toBeVisible()
  await app.screenshot('06-cookpad-premium-name-and-photo')
})
