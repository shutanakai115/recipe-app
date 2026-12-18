import { test as base } from '@e2e-dev/web'
import { describe, expect } from 'e2e'
import { d1Exec } from '../scripts/cf.ts'

const REGISTERED = '鶏むね肉の照り焼き'
const CABBAGE = '試しの塩昆布キャベツ'
const UDON = '試しのねぎ塩うどん'

const CSV = [
  'No,料理名,参考リンク,品目,人数,材料（2人分・1行に1食材）,メモ（手順・コツ）,元の人数,投稿者,要確認',
  `1,${REGISTERED},https://cookpad.com/jp/recipes/1234567,主菜,2人分,鶏むね肉 1枚,焼く,,,`,
  `2,${CABBAGE},https://www.instagram.com/reel/E2EMUSE1/?igsh=abc,副菜,2人分,"キャベツ 1/4個\n塩昆布 ひとつかみ","1. キャベツをちぎる\n2. 塩昆布で和える",不明,@e2e.cook,人数不明のため元の分量`,
  `3,${UDON},https://www.instagram.com/reel/E2EMUSE2/,主食・汁物,2人分,冷凍うどん 2玉,煮る,,e2e.cook,`,
].join('\n')
const ANSWER = `CSV にしました。\n\`\`\`csv\n${CSV}\n\`\`\``

const forgetImported = () =>
  d1Exec('--local', `DELETE FROM dishes WHERE household_id = 'hh_demo' AND name IN ('${CABBAGE}', '${UDON}')`)

const test = base.extend<{ cleanDishes: void }>({
  cleanDishes: [
    async ({}, use) => {
      forgetImported()
      try {
        await use()
      } finally {
        forgetImported()
      }
    },
    { auto: true },
  ],
})

describe('インスタの保存からまとめて取り込む', { session: 'owner' }, () => {
  test.beforeEach(async ({ app, screen }) => {
    await app.open('/dishes')
    await screen.getByRole('main').getByRole('link', '料理を登録').tap()
    await screen.getByRole('link', 'インスタの保存からまとめて取り込む').tap()
    await screen.getByRole('textbox', 'Muse の答え').fill(ANSWER)
    await screen.getByRole('button', '読む').tap()
    await screen.getByText('3件中 2件に印').waitFor()
  })

  test('読んだ一覧は品目ごとに分かれ、登録済みの料理は印が外れていて押せない', async ({ app, screen }) => {
    const registered = screen.getByRole('region', '主菜').getByRole('checkbox', REGISTERED)
    await app.screenshot('01-list-by-course')

    await expect(registered).toBeChecked({ checked: false })
    await expect(registered).toBeDisabled()
    await expect(screen.getByRole('region', '主菜').getByRole('listitem').filter({ hasText: REGISTERED })).toContainText('登録済み')
    await expect(screen.getByRole('region', '副菜').getByRole('checkbox', CABBAGE)).toBeChecked()
    await expect(screen.getByRole('region', '主食').getByRole('checkbox', UDON)).toBeChecked()
    await expect(screen.getByRole('region', '汁物')).toHaveCount(0)
    await expect(screen.getByRole('button', '2件を取り込む')).toBeEnabled()
  })

  test('印の付いた料理を取り込むと、料理の一覧に入る', async ({ app, screen, browser }) => {
    await screen.getByRole('button', '2件を取り込む').tap()
    await screen.getByRole('link', new RegExp(UDON)).waitFor()
    await app.screenshot('02-dishes-after-import')

    await expect(browser).toHaveURL('/dishes')
    await expect(screen.getByRole('link', new RegExp(CABBAGE))).toBeVisible()
    await expect(screen.getByRole('link', new RegExp(UDON))).toBeVisible()
  })

  test('取り込んだ料理の作り方には、取り込みメモと投稿者が出る', async ({ app, screen, browser }) => {
    await screen.getByRole('button', '2件を取り込む').tap()
    await browser.waitForURL('/dishes')

    await screen.getByRole('link', new RegExp(CABBAGE)).tap()

    const memo = screen.getByText(/【取り込みメモ】/)
    await screen.getByRole('heading', CABBAGE).waitFor()
    await browser.reload()
    await screen.scrollUntilVisible(memo)
    await app.screenshot('03-imported-memo')
    await expect(browser).toHaveURL(/\/dishes\/[^/]+$/)
    await expect(memo).toContainText('・何人分のレシピか書いてありませんでした。量は元のレシピのままです')
    await expect(memo).toContainText('1. キャベツをちぎる')
    await expect(memo).toContainText('【投稿者】@e2e.cook')
  })
})
