import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

test('予定のない食事に写真と名前だけで記録でき、同じ食事に足せて、二重には記録しない', { session: 'owner' }, async ({ app, screen }) => {
  const first = `焼きそば ${Date.now()}`
  const second = `卵スープ ${Date.now()}`
  const sheet = screen.getByRole('dialog', '作ったものを記録')
  const open = async () => {
    await screen.getByRole('navigation').getByRole('button', '献立に追加').tap()
    await screen.getByRole('dialog').getByRole('radio', 'もう作った').tap()
    await sheet.getByRole('button', '間食').tap()
  }
  await app.open('/')
  await open()
  await expect(sheet.getByRole('button', '記録する')).toBeDisabled()
  await sheet.getByRole('textbox', '料理名').fill(first)
  await sheet.getByRole('button', '写真を撮る・選ぶ').setInputFiles('public/ogp.png')
  await expect(sheet.getByRole('image', '作った料理の写真')).toBeVisible()
  await sheet.getByRole('button', '記録する').tap()

  const snack = screen.getByRole('region', '間食')
  await expect(screen.getByRole('status').filter({ hasText: `「${first}」を今日の間食に記録しました` })).toBeVisible()
  await expect(snack.getByRole('button', `${first}の写真を大きく見る`)).toBeVisible()
  await expect(snack.getByRole('button', 'ごちそうさま')).toBeVisible()

  await open()
  await sheet.getByRole('textbox', '料理名').fill(first)
  await expect(sheet.getByText(/この間食にもう記録してあります/)).toBeVisible()
  await expect(sheet.getByRole('button', '記録する')).toBeDisabled()
  await app.screenshot('04-already')
  await sheet.getByRole('textbox', '料理名').fill(second)
  await sheet.getByRole('button', '記録する').tap()
  await expect(snack.getByText(first)).toBeVisible()
  await expect(snack.getByText(second)).toBeVisible()
  await app.screenshot('05-two-dishes')
})

test('残っている予定は、どうするか答えるまで記録できない。予定にある料理なら、その予定を作ったことにする', { session: 'owner' }, async ({ app, screen }) => {
  const extra = `冷やしトマト ${Date.now()}`
  const midnight = screen.getByRole('region', '夜食')
  const plus = () => screen.getByRole('navigation').getByRole('button', '献立に追加').tap()
  const planSheet = screen.getByRole('dialog', '献立に追加')
  const sheet = screen.getByRole('dialog', '作ったものを記録')
  await app.open('/')
  for (const name of ['回鍋肉', '肉じゃが']) {
    await plus()
    await planSheet.getByRole('button', '夜食').tap()
    await planSheet.getByRole('region', '全部の料理').getByRole('button', new RegExp(`^${name}`)).tap()
    await expect(midnight.getByText(name)).toBeVisible()
  }

  await plus()
  await planSheet.getByRole('radio', 'もう作った').tap()
  await sheet.getByRole('button', '夜食').tap()
  await sheet.getByRole('textbox', '料理名').fill(extra)
  const left = sheet.getByRole('region', '残っている予定')
  await expect(left.getByRole('group', '回鍋肉')).toBeVisible()
  await expect(left.getByRole('group', '肉じゃが')).toBeVisible()

  await sheet.getByRole('textbox', '料理名').fill('回鍋肉')
  await expect(left.getByRole('group', '回鍋肉')).toBeHidden()
  await expect(sheet.getByRole('button', '記録する')).toBeDisabled()
  await left.getByRole('group', '肉じゃが').getByRole('button', '別の日にずらす').tap()
  await expect(left.getByText(/にずらす\(日を選ぶ\)/)).toBeVisible()
  await left.scrollIntoView()
  await app.screenshot('06-ask-plans')
  await sheet.getByRole('button', '記録する').tap()

  await expect(midnight.getByRole('link', '回鍋肉')).toHaveCount(1)
  await expect(midnight.getByText('作った', { exact: true })).toBeVisible()
  await expect(midnight.getByText('肉じゃが')).toBeHidden()
})

test('明日を選んでいる間は「もう作った」を選べない', { session: 'owner' }, async ({ app, screen }) => {
  await app.open('/')
  await screen.getByRole('navigation').getByRole('button', '献立に追加').tap()
  const sheet = screen.getByRole('dialog', '献立に追加')
  await sheet.getByRole('button', /^明日/).tap()
  await expect(sheet.getByRole('radio', 'もう作った')).toBeDisabled()
  await app.screenshot('07-tomorrow')
})

test('シートの中で料理を登録すると、選んである日と時間の献立に入る', { session: 'owner' }, async ({ app, screen }) => {
  const name = `ねぎ塩焼き ${Date.now()}`
  await app.open('/')
  await screen.getByRole('navigation').getByRole('button', '献立に追加').tap()
  const sheet = screen.getByRole('dialog')
  await sheet.getByRole('button', /^明日/).tap()
  await sheet.getByRole('button', '昼食').tap()
  await sheet.getByRole('searchbox', '料理をさがす').fill(name)
  await sheet.getByRole('button', '新しい料理を登録して追加').tap()
  await expect(sheet.getByRole('textbox', /^料理名/)).toHaveValue(name)
  await app.screenshot('08-register')
  await sheet.getByRole('textbox', '作り方').fill('ねぎと塩で焼く')
  await sheet.getByRole('button', '登録して明日の昼食に追加').tap()
  await expect(screen.getByRole('status').filter({ hasText: `「${name}」を明日の昼食に追加しました` })).toBeVisible()
  await expect(sheet).toBeHidden()

  await app.open('/dishes')
  await expect(screen.getByRole('listitem').filter({ hasText: name })).toBeVisible()
  await expect(screen.getByRole('listitem').filter({ hasText: name }).getByText('レシピがまだ')).toBeHidden()
})

test('名前だけの料理は「レシピがまだ」で絞れて、作り方を入れると印が消える', { session: 'owner' }, async ({ app, screen }) => {
  const name = `目玉焼き ${Date.now()}`
  await app.open('/dishes/new')
  await screen.getByRole('textbox', /^料理名/).fill(name)
  await screen.getByRole('button', '登録する').tap()
  await screen.getByRole('button', 'あとで').tap()
  await screen.getByText('レシピがまだの料理です').waitFor()
  await app.screenshot('09-dish-page')

  await app.open('/dishes')
  await screen.getByRole('button', /^レシピがまだの料理/).tap()
  const row = screen.getByRole('listitem').filter({ hasText: name })
  await expect(row.getByText('レシピがまだ')).toBeVisible()
  await expect(screen.getByRole('listitem').filter({ hasText: 'カレーライス' })).toBeHidden()
  await app.screenshot('10-filter')

  await row.getByRole('link').tap()
  await screen.getByRole('link', 'レシピを入れる').tap()
  await screen.getByRole('textbox', '作り方').fill('割って焼く')
  await screen.getByRole('button', '保存する').tap()
  await expect(screen.getByRole('heading', '作り方')).toBeVisible()
  await expect(screen.getByText('レシピがまだの料理です')).toBeHidden()
})

test('登録はできて献立に入れられなかったときは、そう伝えて料理を選ぶほうへ戻る', { session: 'owner' }, async ({ app, screen, browser }) => {
  const name = `だし巻き ${Date.now()}`
  await app.open('/')
  await screen.getByRole('navigation').getByRole('button', '献立に追加').tap()
  const sheet = screen.getByRole('dialog', /献立に追加|新しい料理を登録/)
  await sheet.getByRole('button', '新しい料理を登録して追加').tap()
  await sheet.getByRole('textbox', /^料理名/).fill(name)
  await browser.route('**/api/plans', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"送れませんでした"}' }))
  await sheet.getByRole('button', '登録して今日の夕食に追加').tap()
  await expect(sheet.getByText(`「${name}」は登録してあります。献立には追加できませんでした: 送れませんでした`)).toBeVisible()
  await expect(sheet.getByRole('region', '全部の料理').getByText(name)).toBeVisible()
  await app.screenshot('11-plan-failed')
})
