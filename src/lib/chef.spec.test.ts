import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  type CookDay,
  type CookedDish,
  type Growth,
  STAGES,
  TEMPERS,
  type Temper,
  birthOf,
  cookDaysOfStage,
  evolutionDue,
  nextStage,
  omenOf,
  outcomeOdds,
  parseLineage,
  rollHappening,
  rollOutcome,
  rollRare,
  rollTemper,
  temperWeights,
} from './chef'
import { addDays } from './dates'

const START = '2026-12-01'
const dish = (dishId: string, more: Partial<CookedDish> = {}): CookedDish => ({
  dishId,
  slot: 'dinner',
  memos: [],
  cooks: 1,
  ...more,
})
const day = (offset: number, ...dishes: CookedDish[]): CookDay => ({ on: addDays(START, offset), dishes })
const growth = (days: CookDay[], more: Partial<Growth> = {}): Growth => ({
  days,
  since: addDays(START, -1),
  previous: null,
  ...more,
})
const sequence = (...values: number[]) => {
  const queue = [...values]
  return () => queue.shift()!
}
const ones = (): Record<Temper, number> => Object.fromEntries(TEMPERS.map((t) => [t, 1])) as Record<Temper, number>
const raised = (weights: Partial<Record<Temper, number>>) => ({ ...ones(), ...weights })

describe('振る舞い(B)', () => {
  describe('生まれつきと系統', () => {
    test('B-001: 届いたときに、ひげ・眉・体格・髪をそれぞれの候補から抽選で1つずつ決める', () => {
      expect(birthOf(sequence(0, 0, 0, 0))).toEqual({ beard: 'none', brow: 'thin', build: 'slim', hair: 'bald' })
      expect(birthOf(sequence(0.99, 0.99, 0.99, 0.99))).toEqual({
        beard: 'bushy',
        brow: 'unibrow',
        build: 'round',
        hair: 'pompadour',
      })
      expect(birthOf(sequence(0.3, 0.5, 0.5, 0.6))).toEqual({
        beard: 'toothbrush',
        brow: 'thick',
        build: 'regular',
        hair: 'bushy',
      })
    })

    test('B-002: 系統は LLM が一覧から選んだものになり、一覧に無い答えのときは、なんでも屋になる', () => {
      expect(parseLineage('chuka')).toBe('chuka')
      expect(parseLineage('patissier')).toBe('patissier')
      expect(parseLineage('french')).toBe('anything')
      expect(parseLineage(undefined)).toBe('anything')
    })
  })

  describe('進化', () => {
    test('B-003: 前の進化より後に料理した日が6日たまると進化する。5日では進化しない', () => {
      const five = [0, 1, 2, 3, 4].map((i) => day(i, dish('a')))
      expect(evolutionDue(growth(five))).toBe(false)
      expect(evolutionDue(growth([...five, day(5, dish('a'))]))).toBe(true)
    })

    test('B-004: 進化した日までに料理した日は、次の進化には数えない', () => {
      const days = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => day(i, dish('a')))
      expect(cookDaysOfStage(growth(days, { since: addDays(START, 5) }))).toBe(2)
    })

    test('B-005: 段は赤ちゃん → よちよち → 見習い → 一人前 → 料理長と進み、料理長の次の進化で独立する', () => {
      expect(STAGES.map(nextStage)).toEqual(['toddler', 'apprentice', 'cook', 'head', 'graduated'])
    })
  })

  describe('気質の出やすさ', () => {
    test('B-006: 料理した日がまだ無いとき、どの気質も出やすさは1', () => {
      expect(temperWeights(growth([]))).toEqual(ones())
    })

    test('B-007: その育て方をした日1日ごとに、その気質の出やすさが3上がる。同じ日に何品あっても1日分で、1品でも当てはまればよい', () => {
      const late = dish('a', { slot: 'late' })
      expect(temperWeights(growth([day(0, late, dish('b', { slot: 'late' }))])).nightOwl).toBe(4)
      expect(temperWeights(growth([day(0, late), day(1, dish('c', { slot: 'late' }))])).nightOwl).toBe(7)
      expect(temperWeights(growth([day(0, dish('d'), late)])).nightOwl).toBe(4)
    })

    test.each<[Temper, CookedDish]>([
      ['nightOwl', dish('x', { slot: 'late' })],
      ['earlyBird', dish('x', { slot: 'breakfast' })],
      ['easygoing', dish('x', { memos: ['failed'] })],
      ['competitive', dish('x', { memos: ['retry'] })],
      ['lively', dish('x', { cooks: 2 })],
      ['glutton', dish('x', { slot: 'snack' })],
      ['lazy', dish('x', { memos: ['microwave'] })],
    ])('B-008: %s は、決まった育て方をした日に出やすくなる(夜食・朝食・失敗・リベンジ・2人で作った・間食・レンチン)', (temper, cooked) => {
      expect(temperWeights(growth([day(0, cooked)]))[temper]).toBe(4)
    })

    test('B-009: 育て方に当てはまらない記録では、その気質は上がらない', () => {
      const plain = temperWeights(growth([day(0, dish('x', { memos: ['retry'] }))]))
      expect(plain).toEqual(raised({ curious: 2, competitive: 4 }))
    })

    test('B-010: 1日に3品以上作った日も、食いしん坊が出やすくなる。2品では上がらない', () => {
      expect(temperWeights(growth([day(0, dish('a'), dish('b'))])).glutton).toBe(1)
      expect(temperWeights(growth([day(0, dish('a'), dish('b'), dish('c'))])).glutton).toBe(4)
    })

    test('B-011: 初めての料理は好奇心、前にも作った料理は職人気質を、1日ごとに1上げる(どの日もどちらかに当たるので小さくする)。前の段や前の子のときの記録も含めて判断する', () => {
      const days = [day(0, dish('a')), day(1, dish('a')), day(2, dish('b'))]
      const weights = temperWeights(growth(days, { since: addDays(START, 0) }))
      expect(weights.curious).toBe(2)
      expect(weights.craftsman).toBe(2)
    })

    test('B-012: 前に料理した日から3日以上空いた日は、のんびりを上げる。2日なら上げない', () => {
      const gap = (offset: number) => temperWeights(growth([day(0, dish('a')), day(offset, dish('a'))])).mellow
      expect(gap(2)).toBe(1)
      expect(gap(3)).toBe(4)
      expect(temperWeights(growth([day(0, dish('a'))])).mellow).toBe(1)
    })

    test('B-013: 前の段の気質は、出やすさが3上がる(性格は少し引き継がれる)', () => {
      expect(temperWeights(growth([], { previous: 'craftsman' }))).toEqual(raised({ craftsman: 4 }))
    })

    test('B-014: 例: 4日とも夜食で、うち2日は初めての料理・2日は前にも作った料理、前の段が職人気質なら、夜ふかしは13/29で約45%', () => {
      const days = [
        day(0, dish('a', { slot: 'late' })),
        day(1, dish('b', { slot: 'late' })),
        day(2, dish('a', { slot: 'late' })),
        day(3, dish('b', { slot: 'late' })),
      ]
      const weights = temperWeights(growth(days, { previous: 'craftsman' }))
      expect(weights).toEqual(raised({ nightOwl: 13, curious: 3, craftsman: 6 }))
    })
  })

  describe('気質の抽選', () => {
    test('B-015: 出やすさの割合どおりに選ばれる', () => {
      const weights = raised({ nightOwl: 13 })
      expect(rollTemper(weights, 0)).toBe('nightOwl')
      expect(rollTemper(weights, 12.99 / 22)).toBe('nightOwl')
      expect(rollTemper(weights, 13 / 22)).toBe('earlyBird')
      expect(rollTemper(weights, 0.999)).toBe('mellow')
    })
  })

  describe('進化の予兆', () => {
    const lateDays = (n: number) => Array.from({ length: n }, (_, i) => day(i, dish('a', { slot: 'late' })))

    test('B-016: 段の3日目からは、いちばん出やすい気質の仕草が予兆として出る。2日目までは出ない', () => {
      expect(omenOf(growth(lateDays(2))).leaning).toBeNull()
      expect(omenOf(growth(lateDays(3))).leaning).toBe('nightOwl')
    })

    test('B-017: いちばん出やすい気質が並んでいるときは、予兆を出さない', () => {
      const tied = [day(0, dish('a', { slot: 'late' })), day(1, dish('b', { slot: 'breakfast' })), day(2, dish('c', { cooks: 2 }))]
      expect(omenOf(growth(tied)).leaning).toBeNull()
    })

    test('B-018: 段の5日目のあとは、そわそわする(次の料理した日で進化する)。4日目まではしない', () => {
      expect(omenOf(growth(lateDays(4))).restless).toBe(false)
      expect(omenOf(growth(lateDays(5))).restless).toBe(true)
    })
  })

  describe('珍しい姿', () => {
    test('B-019: 進化のたびに3%で出て、出たら双子・巨大化・幽霊・見すぎているシェフのどれか', () => {
      expect(rollRare(sequence(0.0299, 0), false)).toBe('twins')
      expect(rollRare(sequence(0.0299, 0.99), false)).toBe('watcher')
      expect(rollRare(sequence(0.03, 0), false)).toBeNull()
    })

    test('B-020: 家の誕生日に進化したときは6%で出る', () => {
      expect(rollRare(sequence(0.0599, 0.5), true)).toBe('ghost')
      expect(rollRare(sequence(0.06, 0), true)).toBeNull()
    })
  })

  describe('ごちそうさまのときのシェフの出来', () => {
    test('B-021: 出来の確率は段で決まる(赤ちゃんは焦げ60%、料理長は大成功25%)', () => {
      expect(STAGES.map((s) => outcomeOdds(s, 0))).toEqual([
        { burnt: 60, plain: 35, great: 5 },
        { burnt: 45, plain: 45, great: 10 },
        { burnt: 30, plain: 55, great: 15 },
        { burnt: 15, plain: 65, great: 20 },
        { burnt: 5, plain: 70, great: 25 },
      ])
    })

    test('B-022: シェフがその料理を前に作った回数1回ごとに、焦げが5%減って大成功が5%増える。最大15%まで', () => {
      expect(outcomeOdds('baby', 1)).toEqual({ burnt: 55, plain: 35, great: 10 })
      expect(outcomeOdds('baby', 3)).toEqual({ burnt: 45, plain: 35, great: 20 })
      expect(outcomeOdds('baby', 4)).toEqual({ burnt: 45, plain: 35, great: 20 })
    })

    test('B-023: 焦げは0%より下がらない', () => {
      expect(outcomeOdds('head', 3)).toEqual({ burnt: 0, plain: 70, great: 30 })
    })

    test('B-024: 出来は確率どおりに抽選する', () => {
      const odds = outcomeOdds('baby', 0)
      expect(rollOutcome(odds, 0.5999)).toBe('burnt')
      expect(rollOutcome(odds, 0.6)).toBe('plain')
      expect(rollOutcome(odds, 0.9499)).toBe('plain')
      expect(rollOutcome(odds, 0.95)).toBe('great')
    })

    test('B-025: ちょっとした出来事は2%で起きる', () => {
      expect(rollHappening(0.0199)).toBe(true)
      expect(rollHappening(0.02)).toBe(false)
    })
  })
})

describe('性質(P)', () => {
  const slot = fc.constantFrom('breakfast', 'lunch', 'snack', 'dinner', 'late' as const)
  const cooked = fc.record({
    dishId: fc.constantFrom('a', 'b', 'c'),
    slot,
    memos: fc.subarray(['failed', 'retry', 'microwave'] as const),
    cooks: fc.integer({ min: 1, max: 2 }),
  })
  const history = fc
    .uniqueArray(fc.integer({ min: 0, max: 40 }), { maxLength: 10 })
    .chain((offsets) => fc.tuple(...offsets.map((o) => fc.array(cooked, { minLength: 1, maxLength: 3 }).map((d) => day(o, ...d)))))
  const previous = fc.constantFrom<Temper | null>(null, ...TEMPERS)
  const run = { seed: 39, numRuns: 200 }

  test('P-001: 気質の出やすさは、記録が並んでいる順番で変わらない', () => {
    fc.assert(
      fc.property(history, previous, (days, prev) => {
        expect(temperWeights(growth(days.toReversed(), { previous: prev }))).toEqual(
          temperWeights(growth(days, { previous: prev })),
        )
      }),
      run,
    )
  })

  test('P-002: 後の日に料理しても、どの気質の出やすさも下がらない', () => {
    fc.assert(
      fc.property(history, fc.array(cooked, { minLength: 1, maxLength: 3 }), previous, (days, later, prev) => {
        const before = temperWeights(growth(days, { previous: prev }))
        const after = temperWeights(growth([...days, day(41, ...later)], { previous: prev }))
        for (const t of TEMPERS) expect(after[t]).toBeGreaterThanOrEqual(before[t])
      }),
      run,
    )
  })

  test('P-003: 出来の確率は、どの段・何回目でも合計100%で、どれも0%以上', () => {
    fc.assert(
      fc.property(fc.constantFrom(...STAGES), fc.nat(20), (stage, times) => {
        const odds = outcomeOdds(stage, times)
        expect(odds.burnt + odds.plain + odds.great).toBe(100)
        expect(Math.min(odds.burnt, odds.plain, odds.great)).toBeGreaterThanOrEqual(0)
      }),
      run,
    )
  })
})
