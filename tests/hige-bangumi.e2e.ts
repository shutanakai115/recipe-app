import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

test.describe('ハロー！ひげキッチン', () => {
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

    await expect(show.getByText('第56回', { exact: false })).toBeVisible()
    await expect(show.getByText('雲丹')).toBeVisible()
  })

  test('番組を止めて画面の右を押すと、次の場面に進む', async ({ app, browser, screen }) => {
    await app.open('/')
    await browser.evaluate(inGame)
    const show = browser.frameLocator('iframe')
    await show.locator('[data-entrance]').waitFor()
    await show.locator('[data-entrance]').waitFor({ state: 'hidden' })
    const knob = show.getByRole('button', 'チャンネルを変える')
    await knob.tap()
    await show.locator('[data-snow]').waitFor()
    await knob.tap()
    await show.getByText('第56回', { exact: false }).waitFor()
    await show.getByRole('button', '止める').tap()
    await screen.tapAt({ x: '80%', y: '40%' })
    await show.getByText('塩を入れる').waitFor()
    await screen.tapAt({ x: '80%', y: '40%' })

    await expect(show.getByText('酢を入れる')).toBeVisible()
    await expect(show.getByRole('button', '再生する')).toBeVisible()
  })

  test('ゲームがテレビを隠している間は番組が止まり、戻すと続きから流れる', async ({ app, browser }) => {
    await app.open('/')
    await browser.evaluate(inGame)
    const show = browser.frameLocator('iframe')
    await show.getByText('第58回', { exact: false }).waitFor()
    const rolling = () => {
      const video = document.querySelector('iframe')!.contentDocument!.querySelector('video')!
      return { paused: video.paused, started: video.currentTime > 0 }
    }
    await expect.poll(() => browser.evaluate(rolling)).toEqual({ paused: false, started: true })
    await browser.evaluate(() => {
      document.querySelector('iframe')!.style.display = 'none'
      return null
    })
    await expect.poll(() => browser.evaluate(rolling)).toEqual({ paused: true, started: true })
    await browser.evaluate(() => {
      document.querySelector('iframe')!.style.display = ''
      return null
    })

    await expect.poll(() => browser.evaluate(rolling)).toEqual({ paused: false, started: true })
  })

  test('アドレスを直接開いても、番組は出ない', async ({ app, screen }) => {
    await app.open('/cook/hige')
    await screen.getByRole('main').or(screen.getByRole('heading')).first().waitFor()

    await expect(screen.getByText('ひげキッチン', { exact: false })).toHaveCount(0)
    await expect(screen.getByRole('button', 'チャンネルを変える')).toHaveCount(0)
  })
})
