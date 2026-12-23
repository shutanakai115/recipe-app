import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { FORMS, OUTCOMES } from './chef'
import { type Growing, REACTIONS, cookShow, drawsMeal, reactionOf, spriteOf } from './chef-show'

const total = (outcome: (typeof OUTCOMES)[number], growing: Growing = null) =>
  cookShow(outcome, growing).reduce((sum, beat) => sum + beat.ms, 0)
const kinds = (outcome: (typeof OUTCOMES)[number], growing: Growing = null) => cookShow(outcome, growing).map((b) => b.kind)

describe('振る舞い(B)', () => {
  test('B-001: ごちそうさまのあとの演出は、焦げとふつうは6.3秒、大成功は8.8秒', () => {
    expect(total('burnt')).toBe(6300)
    expect(total('plain')).toBe(6300)
    expect(total('great')).toBe(8800)
  })

  test('B-002: シェフは調理台まで歩いて2秒作り、皿を出して1.5秒食べてから、出来を見せる', () => {
    for (const outcome of OUTCOMES) {
      expect(kinds(outcome).slice(0, 5)).toEqual(['walk', 'cook', 'serve', 'eat', 'verdict'])
      const [, cook, , eat] = cookShow(outcome, null)
      expect(cook!.ms).toBe(2000)
      expect(eat!.ms).toBe(1500)
    }
  })

  test('B-003: ふつうと大成功は、出来を見せたあとに喜ぶ。焦げは喜ばずに立っている', () => {
    expect(kinds('plain').at(-1)).toBe('cheer')
    expect(kinds('great').at(-1)).toBe('cheer')
    expect(kinds('burnt')).not.toContain('cheer')
  })

  test('B-004: 育ったときと独立したときは、食べたあとに光って姿が入れ替わる。育たない日は光らない', () => {
    for (const growing of ['grew', 'graduated'] as const) {
      expect(kinds('plain', growing)).toEqual([...kinds('plain'), 'glow', 'reveal'])
    }
    for (const outcome of OUTCOMES) expect(kinds(outcome)).not.toContain('glow')
  })

  test('B-005: 絵がまだ無い姿は、同じ段の描けている子で見せる', () => {
    expect(spriteOf('baby')).toBe('baby')
    expect(spriteOf('toddler-lively')).toBe('toddler')
    expect(spriteOf('apprentice-night')).toBe('toddler')
    expect(spriteOf('cook-adventure-calm')).toBe('cook')
    expect(spriteOf('head-together-lively')).toBe('cook')
    expect(spriteOf('watcher')).toBe('watcher')
    expect(spriteOf('nightKing')).toBe('cook')
  })

  test('B-006: シェフを押すと、毎回抽選で反応が1つ決まる', () => {
    expect(reactionOf(() => 0)).toBe('hop')
    expect(reactionOf(() => 0.5)).toBe('turn')
    expect(reactionOf(() => 0.999)).toBe('say')
  })

  test('B-007: 作る・食べるの絵があるのは料理人の姿だけ。ほかの姿は待つ姿のまま、調理台のフライパンと皿で見せる', () => {
    expect(drawsMeal('cook')).toBe(true)
    for (const sprite of ['baby', 'toddler', 'watcher'] as const) expect(drawsMeal(sprite)).toBe(false)
  })
})

describe('性質(P)', () => {
  test('P-001: どの姿にも、出せる絵がある', () => {
    for (const form of FORMS) expect(['baby', 'toddler', 'cook', 'watcher']).toContain(spriteOf(form))
  })

  test('P-002: 抽選がどんな値でも、反応は決まった中のどれか', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), (r) => {
        expect(REACTIONS).toContain(reactionOf(() => r))
      }),
      { seed: 39 },
    )
  })
})
