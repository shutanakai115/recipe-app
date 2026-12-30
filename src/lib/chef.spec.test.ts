import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  type Chef,
  type CookDay,
  type CookedDish,
  FORMS,
  type Growth,
  type Mood,
  NEWBORN,
  STAGES,
  TEMPERS,
  type Temper,
  cookDaysOfStage,
  evolutionDue,
  evolve,
  formOf,
  hiddenOf,
  omenOf,
  outcomeOdds,
  rollHappening,
  rollOutcome,
  rollTemper,
  rollWay,
  temperWeights,
  wayWeights,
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
  opens: 0,
  ...more,
})
const six = (make: (i: number) => CookedDish | CookedDish[], offsets = [0, 1, 2, 3, 4, 5]) =>
  offsets.map((o, i) => day(o, ...[make(i)].flat()))
const PLAIN_IDS = ['a', 'b', 'a', 'b', 'c', 'a']
const plainDays = (offsets?: number[]) => six((i) => dish(PLAIN_IDS[i]!), offsets)
const sequence = (...values: number[]) => {
  const queue = [...values]
  return () => queue.shift()!
}
const ones = (): Record<Temper, number> => Object.fromEntries(TEMPERS.map((t) => [t, 1])) as Record<Temper, number>
const raised = (weights: Partial<Record<Temper, number>>) => ({ ...ones(), ...weights })
const chef = (more: Partial<Chef> & Pick<Chef, 'stage'>): Chef => ({ ...NEWBORN, ...more }) as Chef
const pickTemper = (t: Temper) => (TEMPERS.indexOf(t) + 0.5) / TEMPERS.length
const NOT_SHINY = 0.5

describe('振る舞い(B)', () => {
  describe('進化', () => {
    test('B-001: 前の進化より後に料理した日が6日たまると進化する。5日では進化しない', () => {
      const five = [0, 1, 2, 3, 4].map((i) => day(i, dish('a')))
      expect(evolutionDue(growth(five))).toBe(false)
      expect(evolutionDue(growth([...five, day(5, dish('a'))]))).toBe(true)
    })

    test('B-002: 進化した日までに料理した日は、次の進化には数えない', () => {
      const days = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => day(i, dish('a')))
      expect(cookDaysOfStage(growth(days, { since: addDays(START, 5) }))).toBe(2)
    })

    test('B-003: 赤ちゃんは、どの家にも同じ姿で届く', () => {
      expect(formOf(NEWBORN)).toBe('baby')
      expect(NEWBORN.shiny).toBe(false)
    })

    test.each<[Temper, Mood]>([
      ['curious', 'lively'],
      ['competitive', 'lively'],
      ['lively', 'lively'],
      ['earlyBird', 'lively'],
      ['glutton', 'lively'],
      ['mellow', 'calm'],
      ['craftsman', 'calm'],
      ['nightOwl', 'calm'],
      ['lazy', 'calm'],
      ['easygoing', 'calm'],
    ])('B-004: よちよちの姿は、その進化で引いた気質のまとまりで決まる(%s は %s)', (temper, mood) => {
      const toddler = evolve(NEWBORN, growth([]), sequence(pickTemper(temper), NOT_SHINY))
      expect(toddler).toMatchObject({ stage: 'toddler', temper, mood })
      expect(formOf(toddler as Chef)).toBe(`toddler-${mood}`)
    })

    test('B-005: 見習いは作り方の型の抽選で4つに分かれる。やんちゃか落ち着きかは、よちよちのまま持ち越す', () => {
      const toddler = chef({ stage: 'toddler', mood: 'lively', temper: 'earlyBird' })
      const apprentice = evolve(toddler, growth(plainDays()), sequence(pickTemper('nightOwl'), 0.6, NOT_SHINY))
      expect(apprentice).toMatchObject({ stage: 'apprentice', mood: 'lively', way: 'devoted', temper: 'nightOwl' })
      expect(formOf(apprentice as Chef)).toBe('apprentice-devoted')
    })

    test('B-006: 型の出やすさは1から始まり、夜食の日と2人で作った日は1日ごとに+3、初めての料理の日と、また作った料理の日は+1', () => {
      const days = [
        day(0, dish('a', { slot: 'late' })),
        day(1, dish('b', { slot: 'late' })),
        day(2, dish('c', { slot: 'late' })),
        day(3, dish('d')),
        day(4, dish('a')),
        day(5, dish('b')),
      ]
      expect(wayWeights(growth(days))).toEqual({ night: 10, adventure: 5, devoted: 3, together: 1 })
      expect(wayWeights(growth([day(0, dish('a', { cooks: 2 }))]))).toEqual({
        night: 1,
        adventure: 2,
        devoted: 1,
        together: 4,
      })
    })

    test('B-007: 型は出やすさの割合どおりに選ばれる(例: 夜型10・冒険型5・こだわり型3・なかよし型1なら、夜型は10/19)', () => {
      const weights = { night: 10, adventure: 5, devoted: 3, together: 1 }
      expect(rollWay(weights, 9.99 / 19)).toBe('night')
      expect(rollWay(weights, 10 / 19)).toBe('adventure')
      expect(rollWay(weights, 0.999)).toBe('together')
    })

    test('B-008: 一人前は、見習いの型 × その進化で引いた気質がやんちゃか落ち着きか で8つに分かれる', () => {
      const apprentice = chef({ stage: 'apprentice', mood: 'lively', way: 'night', temper: 'earlyBird' })
      const calm = evolve(apprentice, growth(plainDays()), sequence(0, NOT_SHINY))
      expect(calm).toMatchObject({ stage: 'cook', way: 'night', mood: 'calm' })
      expect(formOf(calm as Chef)).toBe('cook-night-calm')
      const lively = evolve(apprentice, growth(plainDays()), sequence(2 / 19, NOT_SHINY))
      expect(formOf(lively as Chef)).toBe('cook-night-lively')
    })

    test('B-009: 料理長は一人前から1対1。気質は引き直すが、姿は一人前の型とまとまりのまま', () => {
      const cook = chef({ stage: 'cook', mood: 'calm', way: 'together', temper: 'craftsman' })
      const head = evolve(cook, growth(plainDays()), sequence(1.5 / 19, NOT_SHINY))
      expect(head).toMatchObject({ stage: 'head', temper: 'earlyBird', mood: 'calm', way: 'together' })
      expect(formOf(head as Chef)).toBe('head-together-calm')
    })

    test('B-010: 料理長の次の進化で独立する', () => {
      const head = chef({ stage: 'head', mood: 'calm', way: 'together', temper: 'craftsman' })
      expect(evolve(head, growth(plainDays()), sequence(0, NOT_SHINY))).toBe('graduated')
    })

    test('B-011: 姿は全部で29体(赤ちゃん1・よちよち2・見習い4・一人前8・料理長8・隠れキャラ6)', () => {
      expect(new Set(FORMS).size).toBe(29)
      expect(FORMS.filter((f) => f.startsWith('cook-'))).toHaveLength(8)
      expect(FORMS.filter((f) => f.startsWith('head-'))).toHaveLength(8)
    })
  })

  describe('隠れキャラ', () => {
    test('B-012: その段で同じ料理だけを作ると、〇〇一筋になる', () => {
      expect(hiddenOf(growth(six(() => dish('a'))))).toBe('devotee')
      expect(hiddenOf(growth(plainDays()))).toBeNull()
    })

    test('B-013: その段の料理が全部夜食だと、夜の帝王になる。1品でも夜食でなければならない', () => {
      const late = (i: number) => dish(`n${i % 2}`, { slot: 'late' })
      expect(hiddenOf(growth(six(late)))).toBe('nightKing')
      expect(hiddenOf(growth(six((i) => (i === 5 ? [late(i), dish('n0')] : late(i)))))).toBeNull()
    })

    test('B-014: その段の料理が全部初めての料理だと、放浪シェフになる。前の段に作った料理や、同じ日にまた作った料理が混ざるとならない', () => {
      const fresh = (i: number) => dish(`w${i}`)
      expect(hiddenOf(growth(six(fresh)))).toBe('wanderer')
      expect(hiddenOf(growth([day(-3, dish('w5')), ...six(fresh)]))).toBeNull()
      expect(hiddenOf(growth(six((i) => (i === 5 ? [fresh(i), dish('w0')] : fresh(i)))))).toBeNull()
    })

    test('B-015: 失敗のメモが付いた日がその段の半分以上だと、めげないシェフになる。1品に付いていればその日に数える', () => {
      const failing = (n: number) =>
        six((i) => (i < n ? [dish(PLAIN_IDS[i]!, { memos: ['failed'] }), dish('z')] : dish(PLAIN_IDS[i]!)))
      expect(hiddenOf(growth(failing(3)))).toBe('exploder')
      expect(hiddenOf(growth(failing(2)))).toBeNull()
    })

    test('B-016: その段の料理を全部2人で作ると、ふたり屋台になる。1品でも1人で作るとならない', () => {
      const together = (i: number) => dish(PLAIN_IDS[i]!, { cooks: 2 })
      expect(hiddenOf(growth(six(together)))).toBe('duo')
      expect(hiddenOf(growth(six((i) => (i === 5 ? [together(i), dish('a')] : together(i)))))).toBeNull()
    })

    test('B-017: その段でアプリを60回以上開き、6日料理するまでに21日以上かかると、見すぎているシェフになる', () => {
      const spread = plainDays([20, 4, 8, 12, 16, 0])
      expect(hiddenOf(growth(spread, { opens: 60 }))).toBe('watcher')
      expect(hiddenOf(growth(spread, { opens: 59 }))).toBeNull()
      expect(hiddenOf(growth(plainDays([0, 4, 8, 12, 16, 19]), { opens: 60 }))).toBeNull()
    })

    test('B-018: 2つ以上当てはまるときは、一筋 → 夜の帝王 → 放浪 → めげない → ふたり屋台 → 見すぎ の順で先のものになる', () => {
      expect(hiddenOf(growth(six(() => dish('a', { slot: 'late', cooks: 2 }))))).toBe('devotee')
      expect(hiddenOf(growth(six((i) => dish(`n${i % 2}`, { slot: 'late', cooks: 2 }))))).toBe('nightKing')
    })

    test('B-019: その段にまだ料理した日が無ければ、隠れキャラにはならない', () => {
      expect(hiddenOf(growth([]))).toBeNull()
      expect(hiddenOf(growth([day(-2, dish('a'))]))).toBeNull()
    })

    test('B-020: 隠れキャラになった段でも、木の上でなるはずだった子は裏で決まり、次の進化でそこから木に戻る', () => {
      const king = evolve(NEWBORN, growth(six((i) => dish(`n${i % 2}`, { slot: 'late' }))), sequence(0, NOT_SHINY))
      expect(king).toMatchObject({ stage: 'toddler', mood: 'calm', hidden: 'nightKing' })
      expect(formOf(king as Chef)).toBe('nightKing')
      const back = evolve(king as Chef, growth(plainDays()), sequence(0, 0, NOT_SHINY))
      expect(back).toMatchObject({ stage: 'apprentice', mood: 'calm', way: 'night', hidden: null })
      expect(formOf(back as Chef)).toBe('apprentice-night')
    })
  })

  describe('色違い', () => {
    test('B-021: 進化のたびに1/64で色違いになり、次の進化では引き直す', () => {
      const shiny = evolve(NEWBORN, growth(plainDays()), sequence(0, 1 / 64 - 1e-9))
      expect(shiny).toMatchObject({ shiny: true })
      expect(evolve(NEWBORN, growth(plainDays()), sequence(0, 1 / 64))).toMatchObject({ shiny: false })
      expect(evolve(shiny as Chef, growth(plainDays()), sequence(0, 0, NOT_SHINY))).toMatchObject({ shiny: false })
    })
  })

  describe('気質の出やすさ', () => {
    test('B-022: 料理した日がまだ無いとき、どの気質も出やすさは1', () => {
      expect(temperWeights(growth([]), null)).toEqual(ones())
    })

    test('B-023: その育て方をした日1日ごとに、その気質の出やすさが3上がる。同じ日に何品あっても1日分で、1品でも当てはまればよい', () => {
      const late = dish('a', { slot: 'late' })
      expect(temperWeights(growth([day(0, late, dish('b', { slot: 'late' }))]), null).nightOwl).toBe(4)
      expect(temperWeights(growth([day(0, late), day(1, dish('c', { slot: 'late' }))]), null).nightOwl).toBe(7)
      expect(temperWeights(growth([day(0, dish('d'), late)]), null).nightOwl).toBe(4)
    })

    test.each<[Temper, CookedDish]>([
      ['nightOwl', dish('x', { slot: 'late' })],
      ['earlyBird', dish('x', { slot: 'breakfast' })],
      ['easygoing', dish('x', { memos: ['failed'] })],
      ['competitive', dish('x', { memos: ['retry'] })],
      ['lively', dish('x', { cooks: 2 })],
      ['glutton', dish('x', { slot: 'snack' })],
      ['lazy', dish('x', { memos: ['microwave'] })],
    ])('B-024: %s は、決まった育て方をした日に出やすくなる(夜食・朝食・失敗・リベンジ・2人で作った・間食・レンチン)', (temper, cooked) => {
      expect(temperWeights(growth([day(0, cooked)]), null)[temper]).toBe(4)
    })

    test('B-025: 育て方に当てはまらない記録では、その気質は上がらない', () => {
      const plain = temperWeights(growth([day(0, dish('x', { memos: ['retry'] }))]), null)
      expect(plain).toEqual(raised({ curious: 2, competitive: 4 }))
    })

    test('B-026: 1日に3品以上作った日も、食いしん坊が出やすくなる。2品では上がらない', () => {
      expect(temperWeights(growth([day(0, dish('a'), dish('b'))]), null).glutton).toBe(1)
      expect(temperWeights(growth([day(0, dish('a'), dish('b'), dish('c'))]), null).glutton).toBe(4)
    })

    test('B-027: 初めての料理は好奇心、前にも作った料理は職人気質を、1日ごとに1上げる(どの日もどちらかに当たるので小さくする)。前の段や前の子のときの記録も含めて判断する', () => {
      const days = [day(0, dish('a')), day(1, dish('a')), day(2, dish('b'))]
      const weights = temperWeights(growth(days, { since: addDays(START, 0) }), null)
      expect(weights.curious).toBe(2)
      expect(weights.craftsman).toBe(2)
    })

    test('B-028: 前に料理した日から3日以上空いた日は、のんびりを上げる。2日なら上げない', () => {
      const gap = (offset: number) => temperWeights(growth([day(0, dish('a')), day(offset, dish('a'))]), null).mellow
      expect(gap(2)).toBe(1)
      expect(gap(3)).toBe(4)
      expect(temperWeights(growth([day(0, dish('a'))]), null).mellow).toBe(1)
    })

    test('B-029: 前の段の気質は、出やすさが3上がる(性格は少し引き継がれる)', () => {
      expect(temperWeights(growth([]), 'craftsman')).toEqual(raised({ craftsman: 4 }))
    })

    test('B-030: 例: 4日とも夜食で、うち2日は初めての料理・2日は前にも作った料理、前の段が職人気質なら、夜ふかしは13/29で約45%', () => {
      const days = [
        day(0, dish('a', { slot: 'late' })),
        day(1, dish('b', { slot: 'late' })),
        day(2, dish('a', { slot: 'late' })),
        day(3, dish('b', { slot: 'late' })),
      ]
      expect(temperWeights(growth(days), 'craftsman')).toEqual(raised({ nightOwl: 13, curious: 3, craftsman: 6 }))
    })

    test('B-031: 気質は出やすさの割合どおりに選ばれる', () => {
      const weights = raised({ nightOwl: 13 })
      expect(rollTemper(weights, 0)).toBe('nightOwl')
      expect(rollTemper(weights, 12.99 / 22)).toBe('nightOwl')
      expect(rollTemper(weights, 13 / 22)).toBe('earlyBird')
      expect(rollTemper(weights, 0.999)).toBe('mellow')
    })
  })

  describe('進化の予兆', () => {
    const lateDays = (n: number) => Array.from({ length: n }, (_, i) => day(i, dish('a', { slot: 'late' })))

    test('B-032: 段の3日目からは、いちばん出やすい気質の仕草が予兆として出る。2日目までは出ない', () => {
      expect(omenOf(growth(lateDays(2)), null).leaning).toBeNull()
      expect(omenOf(growth(lateDays(3)), null).leaning).toBe('nightOwl')
    })

    test('B-033: いちばん出やすい気質が並んでいるときは、予兆を出さない', () => {
      const tied = [day(0, dish('a', { slot: 'late' })), day(1, dish('b', { slot: 'breakfast' })), day(2, dish('c', { cooks: 2 }))]
      expect(omenOf(growth(tied), null).leaning).toBeNull()
    })

    test('B-034: 段の5日目のあとは、そわそわする(次の料理した日で進化する)。4日目まではしない', () => {
      expect(omenOf(growth(lateDays(4)), null).restless).toBe(false)
      expect(omenOf(growth(lateDays(5)), null).restless).toBe(true)
    })
  })

  describe('ごちそうさまのときのシェフの出来', () => {
    test('B-035: 出来の確率は段で決まる(赤ちゃんは焦げ60%、料理長は大成功25%)', () => {
      expect(STAGES.map((s) => outcomeOdds(s, 0))).toEqual([
        { burnt: 60, plain: 35, great: 5 },
        { burnt: 45, plain: 45, great: 10 },
        { burnt: 30, plain: 55, great: 15 },
        { burnt: 15, plain: 65, great: 20 },
        { burnt: 5, plain: 70, great: 25 },
      ])
    })

    test('B-036: シェフがその料理を前に作った回数1回ごとに、焦げが5%減って大成功が5%増える。最大15%まで', () => {
      expect(outcomeOdds('baby', 1)).toEqual({ burnt: 55, plain: 35, great: 10 })
      expect(outcomeOdds('baby', 3)).toEqual({ burnt: 45, plain: 35, great: 20 })
      expect(outcomeOdds('baby', 4)).toEqual({ burnt: 45, plain: 35, great: 20 })
    })

    test('B-037: 焦げは0%より下がらない', () => {
      expect(outcomeOdds('head', 3)).toEqual({ burnt: 0, plain: 70, great: 30 })
    })

    test('B-038: 出来は確率どおりに抽選する', () => {
      const odds = outcomeOdds('baby', 0)
      expect(rollOutcome(odds, 0.5999)).toBe('burnt')
      expect(rollOutcome(odds, 0.6)).toBe('plain')
      expect(rollOutcome(odds, 0.9499)).toBe('plain')
      expect(rollOutcome(odds, 0.95)).toBe('great')
    })

    test('B-039: ちょっとした出来事は2%で起きる', () => {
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
        expect(temperWeights(growth(days.toReversed()), prev)).toEqual(temperWeights(growth(days), prev))
      }),
      run,
    )
  })

  test('P-002: 後の日に料理しても、どの気質の出やすさも下がらない', () => {
    fc.assert(
      fc.property(history, fc.array(cooked, { minLength: 1, maxLength: 3 }), previous, (days, later, prev) => {
        const before = temperWeights(growth(days), prev)
        const after = temperWeights(growth([...days, day(41, ...later)]), prev)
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

  test('P-004: どう育てても、4回の進化で29体のどれかを通り、見習いで決まった型は料理長まで変わらず、5回目で独立する', () => {
    const life = fc.tuple(
      fc.array(fc.array(cooked, { minLength: 1, maxLength: 3 }), { minLength: 30, maxLength: 30 }),
      fc.array(fc.nat(80), { minLength: 5, maxLength: 5 }),
      fc.array(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), { minLength: 15, maxLength: 15 }),
    )
    fc.assert(
      fc.property(life, ([meals, opens, rolls]) => {
        const days = meals.map((m, i) => day(i, ...m))
        const random = sequence(...rolls)
        let current: Chef = NEWBORN
        const path: Chef[] = []
        for (const k of [0, 1, 2, 3]) {
          const next = evolve(current, growth(days.slice(0, 6 * k + 6), { since: addDays(START, 6 * k - 1), opens: opens[k]! }), random)
          expect(next).not.toBe('graduated')
          current = next as Chef
          path.push(current)
          expect(FORMS).toContain(formOf(current))
        }
        expect(path.map((c) => c.stage)).toEqual(['toddler', 'apprentice', 'cook', 'head'])
        expect((path[3] as { way: string }).way).toBe((path[1] as { way: string }).way)
        expect((path[3] as { mood: string }).mood).toBe((path[2] as { mood: string }).mood)
        expect(evolve(current, growth(days, { since: addDays(START, 23), opens: opens[4]! }), random)).toBe('graduated')
      }),
      run,
    )
  })
})
