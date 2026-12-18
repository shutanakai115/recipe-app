import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

test('B-003: 設定のタグ一覧で、最初からあるタグには消すボタンが出ない', { session: 'owner' }, async ({ app, screen }) => {
  await app.open('/settings')
  const row = (text: string) => screen.getByRole('listitem').filter({ hasText: text })

  for (const name of ['最高', 'リピあり', '苦手', '主菜']) {
    await expect(row(name)).toBeVisible()
    await expect(row(name).getByRole('button', '消す')).toHaveCount(0)
  }
})

test('献立に追加すると、好評の料理がおすすめに出る', { session: 'owner' }, async ({ app, screen }) => {
  await app.open('/')
  await screen.getByRole('main').getByRole('button', '献立に追加').tap()

  await expect(screen.getByRole('region', 'おすすめ').getByRole('button').first()).toBeVisible()
})
