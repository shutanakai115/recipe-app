import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { HIDDEN, STAGES, TEMPERS } from './chef'
import {
  type ChefLife,
  FRAME_COLORS,
  GROWN_HEAD,
  type GrownForm,
  type GrownStage,
  type Scene,
  type Seen,
  type Sight,
  buttonForm,
  cookingForm,
  favoriteDish,
  frameColors,
  grownLine,
  keepsakes,
  parseChefName,
  parseSight,
  pendingScenes,
  residentForm,
  sightOf,
  wallFor,
  wallPhotos,
} from './chef-scenes'

const FORM_OF: Record<GrownStage, GrownForm['form']> = {
  toddler: 'toddler-lively',
  apprentice: 'apprentice-night',
  cook: 'cook-night-calm',
  head: 'head-night-calm',
}
const grown = (stage: GrownStage): GrownForm => ({ stage, form: FORM_OF[stage], temper: 'nightOwl', hidden: null, since: `on-${stage}` })
const ALL: GrownStage[] = ['toddler', 'apprentice', 'cook', 'head']
const life = (id: string, stages: GrownStage[] = [], leftOn: string | null = null): ChefLife => ({
  id,
  name: `${id}の名前`,
  bornOn: 'born',
  leftOn,
  forms: stages.map(grown),
})
const left = (id: string) => life(id, ALL, 'left')
const saw =
  (sights: Record<string, Sight[]>): Seen =>
  (chefId, sight) =>
    sights[chefId]?.includes(sight) ?? false
const nothing = saw({})
const farewell = (id: string): Scene => ({ kind: 'graduated', chefId: id, name: `${id}の名前`, form: 'head-night-calm' })

describe('振る舞い(B)', () => {
  describe('だれに、どの場面を見せるか', () => {
    test('B-001: まだ登場を見ていない人には、もう家にいる子でも登場から見せる', () => {
      expect(pendingScenes([life('a')], nothing)).toEqual([{ kind: 'arrived', chefId: 'a', name: 'aの名前' }])
      expect(pendingScenes([life('a')], saw({ a: ['arrived'] }))).toEqual([])
    })

    test('B-002: 1人が進化を見たあとも、もう1人には同じ進化を見せる', () => {
      const chefs = [life('a', ['toddler'])]
      const scene = { kind: 'grew', chefId: 'a', from: 'baby', to: grown('toddler') }
      expect(pendingScenes(chefs, saw({ a: ['arrived', 'toddler'] }))).toEqual([])
      expect(pendingScenes(chefs, saw({ a: ['arrived'] }))).toEqual([scene])
    })

    test('B-003: 見ていない進化がたまったら、最後に見た姿から今の姿への1回にまとめる', () => {
      const seen = saw({ a: ['arrived', 'toddler'] })
      expect(pendingScenes([life('a', ['toddler', 'apprentice', 'cook'])], seen)).toEqual([
        { kind: 'grew', chefId: 'a', from: 'toddler-lively', to: grown('cook') },
      ])
    })

    test('B-004: 登場を見る前に育っていた子は、赤ちゃんで登場してから今の姿に育つ', () => {
      const scenes = pendingScenes([life('a', ['toddler', 'apprentice'])], nothing)
      expect(scenes.map((s) => s.kind)).toEqual(['arrived', 'grew'])
      expect(scenes[1]).toMatchObject({ from: 'baby', to: { stage: 'apprentice' } })
    })

    test('B-005: 旅立ちを見ていない人には、まず旅立ちだけを見せる。次の子の登場は、そのあと部屋を開いたとき', () => {
      const chefs = [left('a'), life('b')]
      expect(pendingScenes(chefs, saw({ a: ['arrived', 'cook'] }))).toEqual([farewell('a')])
      expect(pendingScenes(chefs, saw({ a: ['arrived', 'graduated'] }))).toEqual([{ kind: 'arrived', chefId: 'b', name: 'bの名前' }])
    })

    test('B-006: 一度も会っていない子の旅立ちは見せない。あとから家に入った人は、今いる子の登場から始まる', () => {
      expect(pendingScenes([left('a'), life('b')], nothing).map((s) => s.kind)).toEqual(['arrived'])
      expect(pendingScenes([left('a'), life('b')], nothing)[0]!.chefId).toBe('b')
    })

    test('B-007: 場面を見たら、登場・育った先の段・旅立ちのどれを見たかを残す', () => {
      expect(sightOf({ kind: 'arrived', chefId: 'a', name: '' })).toBe('arrived')
      expect(sightOf({ kind: 'grew', chefId: 'a', from: 'baby', to: grown('cook') })).toBe('cook')
      expect(sightOf(farewell('a'))).toBe('graduated')
    })

    test('B-008: ごちそうさまの料理は、このあと見せる場面の前の姿で作る。見せる場面が無ければ今の姿で作る', () => {
      const arrived: Scene = { kind: 'arrived', chefId: 'a', name: '' }
      const grew: Scene = { kind: 'grew', chefId: 'a', from: 'toddler-calm', to: grown('apprentice') }
      expect(cookingForm([], 'cook-night-calm')).toBe('cook-night-calm')
      expect(cookingForm([arrived], 'baby')).toBe('baby')
      expect(cookingForm([arrived, grew], 'apprentice-night')).toBe('toddler-calm')
      expect(cookingForm([farewell('a')], 'baby')).toBe('head-night-calm')
    })

    test('B-019: 場面を見せる前の部屋には、進化なら育つ前の姿がいる。登場と旅立ちの前は、だれも歩いていない', () => {
      expect(residentForm([], 'cook-night-calm')).toBe('cook-night-calm')
      expect(residentForm([{ kind: 'grew', chefId: 'a', from: 'baby', to: grown('toddler') }], 'toddler-lively')).toBe('baby')
      expect(residentForm([{ kind: 'arrived', chefId: 'a', name: '' }], 'baby')).toBeNull()
      expect(residentForm([farewell('a')], 'baby')).toBeNull()
    })

    test('B-020: シェフの部屋を見るボタンには、今の姿の顔を出す。進化や旅立ちの場面を見るまでは前の姿の顔のままで、登場を見るまでは顔を出さない', () => {
      const arrived: Scene = { kind: 'arrived', chefId: 'a', name: '' }
      const grew: Scene = { kind: 'grew', chefId: 'a', from: 'toddler-calm', to: grown('apprentice') }
      expect(buttonForm([], 'cook-night-calm')).toBe('cook-night-calm')
      expect(buttonForm([grew], 'apprentice-night')).toBe('toddler-calm')
      expect(buttonForm([farewell('a')], 'baby')).toBe('head-night-calm')
      expect(buttonForm([arrived], 'baby')).toBeNull()
      expect(buttonForm([arrived, grew], 'apprentice-night')).toBeNull()
    })
  })

  describe('壁の写真', () => {
    test('B-009: 旅立った子の写真は、新しい2人までを壁に並べる。3人目からはいちばん古い写真を下ろし、残る写真は動かさない', () => {
      const slots = (chefs: ChefLife[]) => wallPhotos(chefs).map((p) => [p.chefId, p.slot])
      expect(slots([life('a')])).toEqual([])
      expect(slots([left('a'), life('b')])).toEqual([['a', 0]])
      expect(slots([left('a'), left('b')])).toEqual([['a', 0], ['b', 1]])
      expect(slots([left('a'), left('b'), left('c')])).toEqual([['b', 1], ['c', 0]])
    })

    test('B-010: 写真には、その子の名前と最後の姿が入る。育つ前なら赤ちゃんの姿が入る', () => {
      expect(wallPhotos([left('a')])[0]).toMatchObject({ name: 'aの名前', form: 'head-night-calm' })
      expect(wallPhotos([life('a', [], 'left')])[0]).toMatchObject({ form: 'baby' })
    })

    test('B-011: 旅立ちを見るまでは、その子の写真を壁に出さない', () => {
      const chefs = [left('a'), left('b'), life('c')]
      const ids = (scenes: Scene[]) => wallFor(chefs, scenes).map((p) => p.chefId)
      expect(ids([farewell('b')])).toEqual(['a'])
      expect(ids([{ kind: 'arrived', chefId: 'c', name: '' }])).toEqual(['a', 'b'])
      expect(ids([])).toEqual(['a', 'b'])
    })

    test('B-012: 枠の色は子ごとに決まっていて、写真を下ろしても、ほかの子が増えても変わらない', () => {
      const color = (chefs: ChefLife[], id: string) => wallPhotos(chefs).find((p) => p.chefId === id)!.color
      const all = [left('a'), left('b'), left('c')]
      expect(color(all.slice(0, 2), 'b')).toBe(color(all, 'b'))
      expect(frameColors(['a', 'b', 'c', 'aa', 'ab', 'chef-1', 'chef-2'])).toMatchInlineSnapshot(`
        [
          "walnut",
          "rose",
          "sage",
          "walnut",
          "sage",
          "rose",
          "walnut",
        ]
      `)
    })
  })

  describe('旅立ちの思い出', () => {
    test('B-013: 赤ちゃんから順に、今の姿になるまでの姿を、その姿になった日と一緒に振り返る', () => {
      expect(keepsakes(life('a', ['toddler', 'apprentice', 'cook']))).toEqual([
        { stage: 'baby', sprite: 'baby', on: 'born' },
        { stage: 'toddler', sprite: 'toddler', on: 'on-toddler' },
        { stage: 'apprentice', sprite: 'apprentice-night', on: 'on-apprentice' },
      ])
    })

    test('B-014: 今と同じ絵の姿は、思い出に出さない', () => {
      expect(keepsakes(left('a')).map((k) => k.stage)).toEqual(['baby', 'toddler', 'apprentice', 'cook'])
      expect(keepsakes(life('a'))).toEqual([])
    })

    test('B-015: いちばん作った料理を1つ出す。同じ回数なら、あとに作ったほう', () => {
      const at = (dishId: string, n: number) => ({ dishId, at: n })
      expect(favoriteDish([at('a', 1), at('b', 2), at('a', 3), at('b', 4), at('a', 5)])).toEqual({ dishId: 'a', times: 3 })
      expect(favoriteDish([at('a', 9), at('b', 2), at('a', 1), at('b', 8)])).toEqual({ dishId: 'a', times: 2 })
      expect(favoriteDish([at('a', 1), at('b', 2)])).toEqual({ dishId: 'b', times: 1 })
      expect(favoriteDish([])).toBeNull()
    })
  })

  describe('名前と記録', () => {
    test('B-016: 名前は1〜12文字。前後の空白は落とす', () => {
      expect(parseChefName(' こむぎ ')).toEqual({ ok: true, value: 'こむぎ' })
      expect(parseChefName('あ'.repeat(12)).ok).toBe(true)
      expect(parseChefName('あ'.repeat(13)).ok).toBe(false)
      expect(parseChefName('  ').ok).toBe(false)
      expect(parseChefName(undefined).ok).toBe(false)
    })

    test('B-017: 見た記録は、どの子のどの場面かがそろったものだけ受け取る', () => {
      expect(parseSight({ chefId: 'a', sight: 'cook' })).toEqual({ ok: true, value: { chefId: 'a', sight: 'cook' } })
      for (const raw of [null, undefined, 'a', {}, { chefId: 'a' }, { sight: 'cook' }, { chefId: 1, sight: 'cook' }, { chefId: 'a', sight: 'baby' }]) {
        expect(parseSight(raw).ok).toBe(false)
      }
    })

    test('B-018: 育ったときは、段の名前と気質の一言を見せる。隠しシェフは、そうなった理由を見せる', () => {
      expect(GROWN_HEAD.apprentice).toBe('見習いになった')
      expect(grownLine({ temper: 'nightOwl', hidden: null })).toBe('夜ふかしが好きみたい')
      expect(grownLine({ temper: 'nightOwl', hidden: 'duo' })).toBe('いつも、いっしょに作ったから')
    })
  })
})

describe('性質(P)', () => {
  const ids = fc.uniqueArray(fc.uuid(), { maxLength: 30 })

  test('P-001: 何人旅立っても、続けて同じ色の枠にはならない', () => {
    fc.assert(
      fc.property(ids, (all) => {
        const colors = frameColors(all)
        expect(colors).toHaveLength(all.length)
        colors.forEach((color, i) => {
          expect(FRAME_COLORS).toContain(color)
          expect(color).not.toBe(colors[i - 1])
        })
      }),
      { seed: 39 },
    )
  })

  test('P-002: あとから旅立つ子が増えても、前の子の枠の色は変わらない', () => {
    fc.assert(
      fc.property(ids, fc.nat(30), (all, n) => {
        expect(frameColors(all.slice(0, n))).toEqual(frameColors(all).slice(0, n))
      }),
      { seed: 39 },
    )
  })

  test('P-003: 出た場面を順に見終えれば、見せる場面は必ず無くなる', () => {
    const lives = fc.array(fc.nat(4), { minLength: 1, maxLength: 5 }).map((counts) =>
      counts.map((n, i) => (i === counts.length - 1 ? life(`c${i}`, ALL.slice(0, n)) : left(`c${i}`))),
    )
    fc.assert(
      fc.property(lives, fc.array(fc.nat(4)), (chefs, met) => {
        const sights = new Set(met.map((i) => `c${i}/arrived`))
        const seen: Seen = (id, sight) => sights.has(`${id}/${sight}`)
        for (let turn = 0; turn < 20; turn++) for (const s of pendingScenes(chefs, seen)) sights.add(`${s.chefId}/${sightOf(s)}`)
        expect(pendingScenes(chefs, seen)).toEqual([])
      }),
      { seed: 39 },
    )
  })

  test('P-004: どの段にも、どの気質と隠しシェフにも、見せる一言がある', () => {
    for (const stage of STAGES.slice(1)) expect(GROWN_HEAD[stage as GrownStage]).toBeTruthy()
    for (const temper of TEMPERS) expect(grownLine({ temper, hidden: null })).toBeTruthy()
    for (const hidden of HIDDEN) expect(grownLine({ temper: 'lazy', hidden })).toBeTruthy()
  })
})
