import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { type SceneBeat, arrivalBeats, farewellBeats, growthBeats, pressedTo, settled } from './chef-beats'

const kinds = (beats: SceneBeat[]) => beats.map((b) => b.kind)
const total = (beats: SceneBeat[]) => beats.reduce((sum, b) => sum + (b.ms ?? 0), 0)
const pressAll = (beats: SceneBeat[]) => {
  const stops: string[] = []
  for (let at = pressedTo(beats, 0); at < beats.length; at = pressedTo(beats, at)) stops.push(beats[at]!.kind)
  return stops
}

describe('振る舞い(B)', () => {
  test('B-001: 登場は、包みを押すまで待つ。ひらくと1.5秒黙ってこちらを見て、名前を付けるのを待つ', () => {
    const beats = arrivalBeats(false)
    expect(kinds(beats)).toEqual(['near', 'bundle', 'rustle', 'unwrap', 'stare', 'mutter', 'stretch', 'naming', 'named'])
    expect(beats.filter((b) => b.ms === null).map((b) => b.kind)).toEqual(['bundle', 'naming'])
    expect(beats.find((b) => b.kind === 'stare')!.ms).toBe(1500)
  })

  test('B-002: 部屋で包みを押して始めたときは、もう一度は待たせない', () => {
    expect(kinds(arrivalBeats(true))).toEqual(kinds(arrivalBeats(false)).filter((k) => k !== 'bundle'))
  })

  test('B-003: 進化は、壁の影が先に次の姿になり、間をおいて本人が追いつく。8.5秒', () => {
    expect(kinds(growthBeats())).toEqual([
      'itch',
      'spotlight',
      'sway',
      'crouch',
      'swell',
      'wonder',
      'catchUp',
      'silhouette',
      'burst',
      'grown',
    ])
    expect(total(growthBeats())).toBe(8510)
  })

  test('B-004: 旅立ちは、切り出し・思い出・最後のひと皿・見送り・だれもいない部屋・壁の写真の順に進む', () => {
    expect(kinds(farewellBeats(2))).toEqual([
      ...['near', 'settle', 'well', 'pause', 'announce', 'hush'],
      ...['aside', 'lightUp', 'memory', 'memory', 'lightDown'],
      ...['return', 'cook', 'serve', 'farewell', 'clear', 'bow', 'likewise'],
      ...['stepOut', 'halt', 'turn', 'silent', 'goodbye', 'leave'],
      ...['gone', 'lightsOut', 'empty', 'toWall', 'hang', 'departed'],
    ])
    expect(farewellBeats(3).filter((b) => b.kind === 'memory').map((b) => b.index)).toEqual([0, 1, 2])
  })

  test('B-005: 旅立ちは、ごちそうさまを押すまで行かない', () => {
    expect(farewellBeats(4).filter((b) => b.ms === null).map((b) => b.kind)).toEqual(['farewell'])
  })

  test('B-006: 押すと次の区切りまで飛ぶ。待っている所・姿が変わる瞬間・写真がかかる瞬間は飛ばさない', () => {
    expect(pressAll(arrivalBeats(false))).toEqual(['bundle', 'rustle', 'naming', 'named'])
    expect(pressAll(growthBeats())).toEqual(['burst'])
    expect(pressAll(farewellBeats(4))).toEqual(['farewell', 'clear', 'hang'])
    const beats = growthBeats()
    const burst = kinds(beats).indexOf('burst')
    expect(pressedTo(beats, burst - 1)).toBe(burst)
  })

  test('B-007: 動きを減らす設定では、歩く・寄る・引くだけを省き、間とせりふは残す', () => {
    const beats = settled(growthBeats())
    expect(beats.filter((b) => b.ms === 0).map((b) => b.kind)).toEqual(['itch', 'catchUp'])
    expect(kinds(beats)).toEqual(kinds(growthBeats()))
    expect(beats.find((b) => b.kind === 'wonder')!.ms).toBe(1300)
    expect(settled(farewellBeats(1)).filter((b) => b.ms === 0).map((b) => b.kind)).toEqual([
      'near',
      'aside',
      'return',
      'stepOut',
      'leave',
      'toWall',
    ])
    expect(settled(arrivalBeats(false)).filter((b) => b.ms === null)).toHaveLength(2)
  })
})

describe('性質(P)', () => {
  test('P-001: どこで押しても、必ず先へ進む', () => {
    fc.assert(
      fc.property(fc.nat(8), fc.nat(40), (memories, from) => {
        const beats = farewellBeats(memories)
        const at = from % beats.length
        expect(pressedTo(beats, at)).toBeGreaterThan(at)
        expect(pressedTo(beats, at)).toBeLessThanOrEqual(beats.length)
      }),
      { seed: 39 },
    )
  })
})
