import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

const NAME_FIELD = '料理名(リンクがあれば、あとでもよい)'

test(
  '古いアドレスの帯から、書きかけを片付けて新しいアドレスへ移ると、同じ人として入り、古い端末はログアウトして新しいアドレスへ送られる',
  { session: 'owner' },
  async ({ app, screen, browser }) => {
    const oldOrigin = app.baseUrl.replace(/\/$/, '')
    const newOrigin = oldOrigin.replace('127.0.0.1', 'localhost')

    await app.open('/settings')
    const invite = await browser.evaluate(() =>
      fetch('/api/invites', { method: 'POST' }).then((res) => res.json() as Promise<{ url: string }>),
    )
    await app.open(new URL(invite.url).pathname + new URL(invite.url).search)
    await screen.getByRole('button', 'このままブラウザで使う').tap()
    await screen.getByRole('radio', 'パートナー').tap()
    await screen.getByRole('button', '入る').tap()
    await browser.waitForURL(`${oldOrigin}/`)

    await browser.evaluate(() => {
      localStorage.setItem('dev-move', JSON.stringify({ from: '127.0.0.1', to: 'localhost' }))
      return null
    })
    await browser.reload()
    const banner = screen.getByRole('region', 'uMaクッキングに引っ越しました')
    await screen.getByRole('button', 'シェフの部屋を見る').waitFor()
    await expect(banner).toBeInViewport()
    await app.screenshot('01-old-host-banner')

    await app.open('/shopping')
    const ginger = screen.getByRole('main').getByRole('checkbox', /^生姜/)
    await browser.setNetwork('offline')
    await ginger.tap()
    await banner.getByRole('button', '新しいアドレスへ移る').tap()
    await expect(banner.getByText(/^送れていない買い物の印があります/)).toBeVisible()
    await app.screenshot('02-unsent-marks-block-move')
    await ginger.tap()
    await browser.setNetwork('online')

    await app.open('/dishes/new')
    await screen.getByRole('main').getByRole('textbox', NAME_FIELD).fill('書きかけの豚汁')
    await screen.getByRole('link', '料理の一覧').tap()
    await banner.getByRole('button', '新しいアドレスへ移る').tap()
    await expect(banner.getByText(/^書きかけの料理があります/)).toBeVisible()
    await expect(browser).toHaveURL(`${oldOrigin}/dishes`)
    await app.screenshot('03-draft-blocks-move')

    await screen.getByRole('main').getByRole('link', '料理を登録').tap()
    await screen.getByRole('main').getByRole('button', 'クリア').tap()
    await screen.getByRole('main').getByText('前の続きです').waitFor({ state: 'hidden' })
    await banner.getByRole('button', '新しいアドレスへ移る').tap()
    await browser.waitForURL(new RegExp(`^${newOrigin}/join\\?t=`))
    await expect(screen.getByRole('heading', 'ホーム画面に追加して使います')).toBeVisible()
    await app.screenshot('04-new-host-install-guide')

    await screen.getByRole('button', 'このままブラウザで使う').tap()
    await expect(screen.getByRole('heading', 'パートナーとして入ります')).toBeVisible()
    await expect(screen.getByRole('radio')).toHaveCount(0)
    await app.screenshot('05-join-as-mover')
    await screen.getByRole('button', '入る').tap()
    await browser.waitForURL(`${newOrigin}/`)
    await expect(screen.getByRole('region', 'uMaクッキングに引っ越しました')).toHaveCount(0)
    await app.screenshot('06-new-host-signed-in')

    await browser.goto(`${oldOrigin}/shopping`)
    await browser.waitForURL(`${newOrigin}/shopping`)
    await expect(screen.getByRole('heading', '買い物')).toBeVisible()
    await app.screenshot('07-old-host-forwards')
  },
)
