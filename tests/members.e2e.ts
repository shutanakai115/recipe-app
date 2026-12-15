import { readFileSync } from 'node:fs'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

// pnpm db:seed:local writes a fresh invite for the demo household on every run
function seedInviteToken() {
  const text = readFileSync('.wrangler/seed-invite.txt', 'utf8')
  const token = /\/join\?t=([\w-]+)/.exec(text)?.[1]
  if (!token) throw new Error('No invite link in .wrangler/seed-invite.txt. Run pnpm db:seed:local first')
  return token
}

test.setup('招待で持ち主として入る', { sessions: ['owner'] }, async ({ app, screen, browser, session }) => {
  await app.open(`/join?t=${seedInviteToken()}`)
  await screen.getByRole('button', 'このままブラウザで使う').tap()
  await screen.getByRole('radio', 'わたし').tap()
  await screen.getByRole('button', '入る').tap()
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
