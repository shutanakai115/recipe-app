import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

test.describe('ひげの料理教室', () => {
  const inGame = () => {
    const frame = document.createElement('iframe')
    frame.src = '/cook/hige'
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'
    document.body.replaceChildren(frame)
    return null
  }

  test('ログインしていなくても、部屋からテレビに入り、つまみで砂嵐の先の再放送が映る', async ({ app, browser }) => {
    await app.open('/')
    await browser.evaluate(inGame)
    const show = browser.frameLocator('iframe')
    await show.locator('[data-entrance]').waitFor()
    await show.locator('[data-entrance]').waitFor({ state: 'hidden' })
    const knob = show.getByRole('button', 'チャンネルを変える')
    await knob.tap()
    await show.locator('[data-snow]').waitFor()
    await knob.tap()

    await expect(show.getByText('第56回')).toBeVisible()
    await expect(show.getByText('雲丹の酢の物')).toBeVisible()
  })

  test('アドレスを直接開いても、番組は出ない', async ({ app, screen }) => {
    await app.open('/cook/hige')
    await screen.getByRole('main').or(screen.getByRole('heading')).first().waitFor()

    await expect(screen.getByText('ひげの料理教室')).toHaveCount(0)
    await expect(screen.getByRole('button', 'チャンネルを変える')).toHaveCount(0)
  })
})
