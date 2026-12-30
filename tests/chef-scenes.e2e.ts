import { execFileSync } from 'node:child_process'
import { test as base, describe } from '@e2e-dev/web'
import { expect } from 'e2e'
import { d1Exec } from '../scripts/cf.ts'

const HOUSE = "household_id = 'hh_demo'"

const wipeChefs = () =>
  d1Exec(
    '--local',
    ['chef_sights', 'chef_cooks', 'chef_forms']
      .map((table) => `DELETE FROM ${table} WHERE chef_id IN (SELECT id FROM chefs WHERE ${HOUSE});`)
      .concat(`DELETE FROM chefs WHERE ${HOUSE};`)
      .join('\n'),
  )

const addChef = (id: string, name: string, graduated: string | null) =>
  d1Exec(
    '--local',
    `INSERT INTO chefs (id, household_id, name, born_on, graduated_on) VALUES ('${id}', 'hh_demo', '${name}', '2026-10-01', ${graduated ? `'${graduated}'` : 'NULL'});
    INSERT INTO chef_forms (chef_id, stage, mood, way, temper, shiny, since) VALUES ('${id}', 'toddler', 'calm', NULL, 'nightOwl', 0, '2026-10-10');`,
  )

const markSeen = (id: string, sight: string) =>
  d1Exec('--local', `INSERT INTO chef_sights (member_id, chef_id, sight) VALUES ('m_demo_1', '${id}', '${sight}');`)

const test = base.extend<{ chefs: { add: typeof addChef; seen: typeof markSeen } }>({
  chefs: async ({}, use) => {
    wipeChefs()
    try {
      await use({ add: addChef, seen: markSeen })
    } finally {
      wipeChefs()
    }
  },
})

const inviteLink = () =>
  execFileSync('node', ['.claude/skills/verify-jisui/scripts/invite.ts'], { encoding: 'utf8' }).trim().split('\n').at(-1)!

describe('シェフの場面', () => {
  test('包みをひらいて付けた名前は、もう1人の名前付けにも入っている', { session: 'owner' }, async ({ app, screen, chefs, browser }) => {
    void chefs
    const chef = screen.getByRole('button', 'シェフの部屋を見る')
    const bundle = screen.getByRole('button', '包みをひらく')
    const name = screen.getByLabel('シェフの名前')
    await app.open('/')
    await chef.tap()
    await bundle.tap()
    await name.fill('こむぎ')
    await screen.getByRole('button', 'この名前にする').tap()
    await screen.getByRole('button', 'こむぎ(シェフ)').waitFor()

    await browser.clearCookies()
    await app.open(inviteLink())
    await screen.getByRole('button', 'このままブラウザで使う').tap()
    await screen.getByRole('radio', 'パートナー').tap()
    await screen.getByRole('button', '入る').tap()
    await chef.tap()
    await bundle.tap()
    await name.waitFor({ timeout: 20_000 })

    await expect(name).toHaveValue('こむぎ')
  })

  test('育った子の場面を見終えると、次に部屋を開いても同じ場面は流れない', { session: 'owner' }, async ({ app, screen, chefs }) => {
    chefs.add('chef_e2e_1', 'まる', null)
    chefs.seen('chef_e2e_1', 'arrived')
    const chef = screen.getByRole('button', 'シェフの部屋を見る')
    const card = screen.getByText('よちよちになった')
    const resident = screen.getByRole('button', 'まる(シェフ)')
    await app.open('/')
    await chef.tap()
    await card.waitFor({ timeout: 30_000 })
    await card.waitFor({ state: 'hidden' })
    await resident.waitFor()
    await screen.getByRole('button', 'テレビ(予定)').tap()
    await chef.tap()

    await expect(resident).toBeVisible()
    await expect(screen.getByText('むずむず')).toHaveCount(0)
    await expect(screen.getByRole('button', '本棚(料理)')).toBeVisible()
  })

  test('旅立ちは「ごちそうさま」を押すと進み、壁に名前つきの写真が残る', { session: 'owner', timeout: 120_000 }, async ({ app, screen, chefs }) => {
    chefs.add('chef_e2e_2', 'こむぎ', '2026-11-20')
    chefs.seen('chef_e2e_2', 'arrived')
    chefs.seen('chef_e2e_2', 'toddler')
    await app.open('/')
    await screen.getByRole('button', 'シェフの部屋を見る').tap()
    await screen.getByText('めしあがれ').waitFor({ timeout: 60_000 })
    const thanks = screen.getByRole('button', 'ごちそうさま').last()
    await thanks.tap()
    await screen.getByText('こむぎ、旅立つ').waitFor({ timeout: 60_000 })

    await expect(screen.getByRole('button', '旅立ったこむぎの写真')).toBeVisible()
  })
})
