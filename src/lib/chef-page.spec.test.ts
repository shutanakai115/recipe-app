import { describe, expect, test } from 'vitest'
import { FORMS, STAGES, TEMPERS } from './chef'
import { type ChefCooked, STAGE_NAME, TEMPER_NAME, chefPages, formLine, formName, openingPage } from './chef-page'
import type { ChefLife, GrownForm } from './chef-scenes'

const toddler: GrownForm = { stage: 'toddler', form: 'toddler-lively', temper: 'curious', hidden: null, since: '2026-12-07' }
const apprentice: GrownForm = { stage: 'apprentice', form: 'apprentice-night', temper: 'nightOwl', hidden: null, since: '2026-12-14' }
const chef = (id: string, leftOn: string | null = null, forms: GrownForm[] = []): ChefLife => ({
  id,
  name: `${id}の名前`,
  bornOn: `${id}-born`,
  leftOn,
  forms,
})
const cooked = (chefId: string, on: string, dishId = 'curry', outcome: ChefCooked['outcome'] = 'plain', at = 0): ChefCooked => ({
  chefId,
  dishId,
  on,
  at,
  outcome,
})

describe('振る舞い(B)', () => {
  describe('並び', () => {
    test('B-001: いまの子が最初で、そのあとに旅立った子が新しい順に並ぶ', () => {
      const pages = chefPages([chef('a', '2026-10-01'), chef('b', '2026-11-01'), chef('c')], [])
      expect(pages.map((p) => p.chefId)).toEqual(['c', 'b', 'a'])
    })

    test('B-002: 生まれた順に何代目かを数え、いまの子も数に入る', () => {
      const pages = chefPages([chef('a', '2026-10-01'), chef('b', '2026-11-01'), chef('c')], [])
      expect(pages.map((p) => [p.chefId, p.generation])).toEqual([
        ['c', 3],
        ['b', 2],
        ['a', 1],
      ])
      expect(chefPages([chef('a')], [])[0]!.generation).toBe(1)
    })

    test('B-003: 壁の写真から開くとその子のページから、シェフから開くといまの子から始まる', () => {
      const pages = chefPages([chef('a', '2026-10-01'), chef('b', '2026-11-01'), chef('c')], [])
      expect(openingPage(pages, 'a')).toBe(2)
      expect(openingPage(pages, 'b')).toBe(1)
      expect(openingPage(pages, null)).toBe(0)
      expect(openingPage(pages, 'gone')).toBe(0)
    })
  })

  describe('1人ぶんのページ', () => {
    test('B-004: 料理した日は、その子が作った日を1日1回で数える。ほかの子が作った日は入らない', () => {
      const [page] = chefPages([chef('a')], [cooked('a', '12-01'), cooked('a', '12-01'), cooked('a', '12-03'), cooked('b', '12-04')])
      expect(page!.cookDays).toBe(2)
    })

    test('B-005: 出来は、焦げ・ふつう・大成功がそれぞれ何回だったかを出す', () => {
      const [page] = chefPages(
        [chef('a')],
        [cooked('a', '1', 'x', 'burnt'), cooked('a', '2', 'x', 'great'), cooked('a', '3', 'x', 'great'), cooked('b', '3', 'x', 'burnt')],
      )
      expect(page!.outcomes).toEqual({ burnt: 1, plain: 0, great: 2 })
      expect(chefPages([chef('a')], [])[0]!.outcomes).toEqual({ burnt: 0, plain: 0, great: 0 })
    })

    test('B-006: いちばん作った料理を1つ出す。同じ回数なら、あとに作ったほう。まだ作っていなければ出さない', () => {
      const pages = chefPages(
        [chef('a')],
        [cooked('a', '1', 'x', 'plain', 1), cooked('a', '2', 'y', 'plain', 2), cooked('a', '3', 'y', 'plain', 3), cooked('b', '4', 'x')],
      )
      expect(pages[0]!.favorite).toEqual({ dishId: 'y', times: 2 })
      expect(chefPages([chef('a')], [])[0]!.favorite).toBeNull()
    })

    test('B-007: 姿の歩みは赤ちゃんから今の姿まで、その姿になった日とそのときの気質を並べる', () => {
      const [page] = chefPages([chef('a', null, [toddler, apprentice])], [])
      expect(page!.path).toEqual([
        { stage: 'baby', form: 'baby', temper: null, since: 'a-born' },
        { stage: 'toddler', form: 'toddler-lively', temper: 'curious', since: '2026-12-07' },
        { stage: 'apprentice', form: 'apprentice-night', temper: 'nightOwl', since: '2026-12-14' },
      ])
    })

    test('B-008: 今の姿と気質は、いちばん新しい姿のもの。赤ちゃんには気質がまだ無い', () => {
      const [grown] = chefPages([chef('a', null, [toddler, apprentice])], [])
      expect([grown!.form, grown!.stage, grown!.temper]).toEqual(['apprentice-night', 'apprentice', 'nightOwl'])
      const [baby] = chefPages([chef('a')], [])
      expect([baby!.form, baby!.stage, baby!.temper]).toEqual(['baby', 'baby', null])
    })

    test('B-009: 旅立った子は、生まれた日と旅立った日を出す。いまの子は旅立った日を持たない', () => {
      const [now, past] = chefPages([chef('a', '2026-11-01'), chef('b')], [])
      expect([now!.bornOn, now!.leftOn, now!.name]).toEqual(['b-born', null, 'bの名前'])
      expect([past!.bornOn, past!.leftOn]).toEqual(['a-born', '2026-11-01'])
    })
  })

  describe('名前と言葉', () => {
    test('B-010: どの姿にも名前と一言があり、名前はほかの姿と重ならない', () => {
      const names = FORMS.map((f) => formName(f, 'カレー'))
      expect(new Set(names).size).toBe(FORMS.length)
      for (const form of FORMS) {
        expect(formName(form, 'カレー')).toMatch(/./)
        expect(formLine(form)).toMatch(/./)
      }
    })

    test('B-011: 一筋のシェフは、いちばん作った料理の名前を付けて呼ぶ。料理が分からなければ「料理一筋」', () => {
      expect(formName('devotee', 'カレー')).toBe('カレー一筋')
      expect(formName('devotee')).toBe('料理一筋')
      expect(formName('watcher', 'カレー')).toBe('見すぎているシェフ')
    })

    test('B-012: どの段にもどの気質にも、画面に出す言葉がある', () => {
      expect(STAGES.map((s) => STAGE_NAME[s])).toEqual(['赤ちゃん', 'よちよち', '見習い', '一人前', '料理長'])
      expect(new Set(TEMPERS.map((t) => TEMPER_NAME[t])).size).toBe(TEMPERS.length)
      for (const temper of TEMPERS) expect(TEMPER_NAME[temper]).toMatch(/./)
    })
  })
})
