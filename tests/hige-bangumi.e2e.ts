import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

test.describe('ひげの料理教室', () => {
  test.beforeEach(async ({ app, screen }) => {
    await app.open('/cook/hige')
    await screen.getByText('第58回').waitFor()
  })

  test('ログインしていなくても、つまみで砂嵐の先の再放送が映る', async ({ screen, browser }) => {
    const knob = screen.getByRole('button', 'チャンネルを変える')
    await knob.tap()
    await browser.locator('[data-snow]').waitFor()
    await knob.tap()

    await expect(screen.getByText('第56回')).toBeVisible()
    await expect(screen.getByText('再放送')).toBeVisible()
    await expect(screen.getByText('雲丹の酢の物')).toBeVisible()
  })

  test('画面の左を押すと、前の場面へ動く', async ({ screen }) => {
    await screen.tapAt({ x: 60, y: 300 })

    await expect(screen.getByText('わかったかな？')).toBeVisible()
  })
})
