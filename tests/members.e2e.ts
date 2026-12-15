import { readFileSync } from 'node:fs'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

// pnpm db:seed:local が書くデモの家の招待。流すたびに token が変わる
function seedInviteToken() {
  const text = readFileSync('.wrangler/seed-invite.txt', 'utf8')
  const token = /\/join\?t=([\w-]+)/.exec(text)?.[1]
  if (!token) throw new Error('.wrangler/seed-invite.txt に招待リンクが無い。pnpm db:seed:local を先に流す')
  return token
}

test.setup('招待で持ち主として入る', { sessions: ['owner'] }, async ({ app, agent, browser, session }) => {
  await app.open(`/join?t=${seedInviteToken()}`)
  await agent.act('ホーム画面に追加せずこのブラウザで使い、「わたし」を選んで家に入る')
  await expect(browser).toHaveURL('/')
  await session.save('owner')
})

test(
  'B-003: 設定のメンバー一覧で、持ち主には外すボタンが出ず、ほかのメンバーには出る',
  { session: 'owner' },
  async ({ app, screen }) => {
    await app.open('/settings')
    const row = (text: string) => screen.getByRole('listitem').filter({ hasText: text })

    await expect(row('パートナー').getByRole('button', '外す')).toBeVisible()
    await expect(row('ゲスト').getByRole('button', '外す')).toBeVisible()
    await expect(row('持ち主')).toContainText('わたし')
    await expect(row('持ち主').getByRole('button', '外す')).toHaveCount(0)
  },
)
