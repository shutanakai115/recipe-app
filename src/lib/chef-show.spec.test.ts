import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { FORMS, OUTCOMES } from './chef'
import { type Growing, REACTIONS, cookShow, reactionOf, spriteOf } from './chef-show'

const total = (outcome: (typeof OUTCOMES)[number], growing: Growing = null) =>
  cookShow(outcome, growing).reduce((sum, beat) => sum + beat.ms, 0)
const kinds = (outcome: (typeof OUTCOMES)[number], growing: Growing = null) => cookShow(outcome, growing).map((b) => b.kind)

describe('振る舞い(B)', () => {
  test('B-001: ごちそうさまのあとの演出は、焦げとふつうは3秒、大成功は6秒', () => {
    expect(total('burnt')).toBe(3000)
    expect(total('plain')).toBe(3000)
    expect(total('great')).toBe(6000)
  })

  test('B-002: シェフは調理台まで歩いて作り、それから出来を見せる', () => {
    for (const outcome of OUTCOMES) expect(kinds(outcome).slice(0, 3)).toEqual(['walk', 'cook', 'taste'])
  })

  test('B-003: ふつうと大成功は、出来を見せたあとに喜ぶ。焦げは喜ばずに食べきる', () => {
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
