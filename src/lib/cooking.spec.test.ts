import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  type CookingLog,
  canStartCooking,
  cookingKey,
  doneSteps,
  forgetMeal,
  keepDay,
  openDish,
  openedDish,
  progressLabel,
  readCookingLog,
  readRecipe,
  servingsNote,
  toggleStep,
  guestChef,
} from './cooking'

const TODAY = '2026-12-15'
const DINNER = cookingKey(TODAY, 'dinner')

describe('料理を始めるを出すとき(B)', () => {
  test('B-001: 今日の枠に予定が1品以上あり、いただきます前なら「料理を始める」を出す', () => {
    expect(canStartCooking(TODAY, false, 2, TODAY)).toBe(true)
    expect(canStartCooking(TODAY, false, 1, TODAY)).toBe(true)
  })

  test('B-002: いただきますを押した枠には出さない', () => {
    expect(canStartCooking(TODAY, true, 2, TODAY)).toBe(false)
  })

  test('B-003: 昨日・明日の枠と、予定が0品の枠には出さない', () => {
    expect(canStartCooking('2026-12-14', false, 2, TODAY)).toBe(false)
    expect(canStartCooking('2026-12-16', false, 2, TODAY)).toBe(false)
    expect(canStartCooking(TODAY, false, 0, TODAY)).toBe(false)
  })
})

describe('作り方の区切り方(B)', () => {
  test('B-004: 「1.」「2.」で区切った文は、番号ごとに1つの手順にし、番号は出さない', () => {
    expect(readRecipe('1. 豚バラでネギを巻く 2. 焼く 3. タレを絡める').steps).toEqual([
      '豚バラでネギを巻く',
      '焼く',
      'タレを絡める',
    ])
    expect(readRecipe('1. ネギを切る。2. 豚バラで巻く。').steps).toEqual(['ネギを切る。', '豚バラで巻く。'])
  })

  test('B-005: 「1．」「1)」「(1)」「①」も番号として区切る', () => {
    expect(readRecipe('1．切る 2．焼く').steps).toEqual(['切る', '焼く'])
    expect(readRecipe('1) 切る 2) 焼く').steps).toEqual(['切る', '焼く'])
    expect(readRecipe('(1) 切る (2) 焼く').steps).toEqual(['切る', '焼く'])
    expect(readRecipe('(9) 切る (10) 焼く').steps).toEqual(['切る', '焼く'])
    expect(readRecipe('①切る ②焼く。⑳盛る').steps).toEqual(['切る', '焼く。', '盛る'])
  })

  test('B-006: 1行に1つずつ書いた手順は、行ごとに1つの手順にする', () => {
    expect(readRecipe('1. 切る\n2. 焼く\n\n3. 盛る').steps).toEqual(['切る', '焼く', '盛る'])
    expect(readRecipe('1. 切る。塩をふる。\n2. 焼く').steps).toEqual(['切る。塩をふる。', '焼く'])
    expect(readRecipe('肉を焼いて休ませる。\n同じフライパンで野菜を炒める。').steps).toEqual([
      '肉を焼いて休ませる。',
      '同じフライパンで野菜を炒める。',
    ])
  })

  test('B-007: 文の途中の数字は区切らない(小さじ1.5、材料1)、手順2つ など)', () => {
    expect(readRecipe('1. 醤油を小さじ1.5入れる 2. 混ぜる').steps).toEqual(['醤油を小さじ1.5入れる', '混ぜる'])
    expect(readRecipe('タレ①を混ぜる\nタレ②をかける').steps).toEqual(['タレ①を混ぜる', 'タレ②をかける'])
    expect(readRecipe('1. 材料1)と材料2)を混ぜる\n2. 焼く').steps).toEqual(['材料1)と材料2)を混ぜる', '焼く'])
  })

  test('B-008: 改行と番号で区切っても1つにしかならない文は、「。」ごとに1つの手順にし、「。」は残す', () => {
    expect(readRecipe('1. ネギを豚バラで巻く。蓋をして焼く。').steps).toEqual(['ネギを豚バラで巻く。', '蓋をして焼く。'])
    expect(readRecipe('ネギを豚バラで巻く。蓋をして焼く。食べやすく切る').steps).toEqual([
      'ネギを豚バラで巻く。',
      '蓋をして焼く。',
      '食べやすく切る',
    ])
    expect(readRecipe('\nネギを巻く。 焼く。\n\n').steps).toEqual(['ネギを巻く。', '焼く。'])
  })

  test('B-009: 番号の無い1行でも、ほかに「コツ」などの行があれば「。」で区切る', () => {
    expect(readRecipe('切る。焼く。\n※好みで七味をかける').steps).toEqual(['切る。', '焼く。'])
  })

  test('B-010: 材料だけを書いた文(区切りの無い1行)は、1つの手順として出す', () => {
    expect(readRecipe('豚バラ 300g／細ねぎ 1束／塩 少々').steps).toEqual(['豚バラ 300g／細ねぎ 1束／塩 少々'])
  })

  test('B-011: 作り方が空なら、手順もコツも無い', () => {
    expect(readRecipe(null)).toEqual({ steps: [], tips: [] })
    expect(readRecipe('')).toEqual({ steps: [], tips: [] })
    expect(readRecipe(' \n\n ')).toEqual({ steps: [], tips: [] })
  })
})

describe('出さない行と、小さく出す行(B)', () => {
  test('B-012: 【取り込みメモ】とその下の「・」の行、【投稿者】の行は出さない', () => {
    const memo = '【取り込みメモ】\n・量は元のレシピのままです\n• 料理名は推して付けました\n\n1. 切る\n2. 焼く\n\n 【投稿者】@cook.hanako'
    expect(readRecipe(memo)).toEqual({ steps: ['切る', '焼く'], tips: [] })
    expect(readRecipe('【取り込みメモ】\n・量は元のままです\n1. 塩・こしょうをふる\n2. 焼く【強火】').steps).toEqual([
      '塩・こしょうをふる',
      '焼く【強火】',
    ])
  })

  test('B-013: 「by ◯◯」の行は出さない', () => {
    expect(readRecipe('1. 切る\n2. 焼く\nby muse')).toEqual({ steps: ['切る', '焼く'], tips: [] })
    expect(readRecipe('1. 切る\n  By Muse')).toEqual({ steps: ['切る'], tips: [] })
    expect(readRecipe('1. 切る\n2. 盛る(photo by 友人)').steps).toEqual(['切る', '盛る(photo by 友人)'])
  })

  test('B-014: 「・」「•」「※」「コツ」「ポイント」で始まる行は、手順でなくコツとして出す', () => {
    const memo = '1. 巻く\n2. 焼く\nコツ: 巻き終わりを下にして焼く\nポイント 強火で\n ※好みで七味\n・ねぎは細めがよい\n• 冷めてもおいしい'
    expect(readRecipe('・前の日に巻いておける\n1. 巻く\n2. 焼く')).toEqual({ steps: ['巻く', '焼く'], tips: ['・前の日に巻いておける'] })
    expect(readRecipe(memo)).toEqual({
      steps: ['巻く', '焼く'],
      tips: ['コツ: 巻き終わりを下にして焼く', 'ポイント 強火で', '※好みで七味', '・ねぎは細めがよい', '• 冷めてもおいしい'],
    })
  })

  test('B-015: 最後の手順のあとに続けて書いた「コツ：」「ポイント：」「※」も、コツとして出す', () => {
    expect(readRecipe('1. 巻く。2. 焼く。コツ：巻き終わりを下にする。')).toEqual({
      steps: ['巻く。', '焼く。'],
      tips: ['コツ：巻き終わりを下にする。'],
    })
    expect(readRecipe('1. 巻く 2. 焼く ポイント:強火で ※好みで七味')).toEqual({
      steps: ['巻く', '焼く'],
      tips: ['ポイント:強火で', '※好みで七味'],
    })
  })

  test('B-016: 文の途中の「コツ」「ポイント」は区切らない', () => {
    expect(readRecipe('1. コツコツ混ぜる\n2. ワンポイントの飾りをのせる').steps).toEqual([
      'コツコツ混ぜる',
      'ワンポイントの飾りをのせる',
    ])
  })
})

describe('人数と進み具合(B)', () => {
  test('B-017: 予定の人数がレシピと違えば、「手順の分量は4人分のままです」と出す', () => {
    expect(servingsNote(2, 4)).toBe('手順の分量は4人分のままです')
    expect(servingsNote(3, 2)).toBe('手順の分量は2人分のままです')
  })

  test('B-018: 人数が同じなら注意は出さない', () => {
    expect(servingsNote(2, 2)).toBeNull()
  })

  test('B-019: 番組の進み具合は「線を引いた数/手順の数」、まだ線が無ければ何も出さない', () => {
    expect(progressLabel([0, 2], 5)).toBe('2/5')
    expect(progressLabel([], 5)).toBe('')
  })

  test('B-020: 作り方の無い料理には進み具合を出さない', () => {
    expect(progressLabel([], 0)).toBe('')
    expect(progressLabel([0], 0)).toBe('')
  })

  test('B-021: 作り方を書き換えて手順が減ったら、無くなった手順の線は数えない', () => {
    expect(progressLabel([0, 3, 4], 4)).toBe('2/4')
    expect(progressLabel([4], 4)).toBe('')
  })
})

describe('線と開いている料理の記録(B)', () => {
  test('B-022: 手順を押すと線が引け、もう一度押すと消える', () => {
    const once = toggleStep({}, DINNER, 'p1', 2)
    expect(doneSteps(once, DINNER, 'p1')).toEqual([2])
    expect(doneSteps(toggleStep(once, DINNER, 'p1', 2), DINNER, 'p1')).toEqual([])
  })

  test('B-023: 線は料理ごとに残り、ほかの料理の線は変わらない', () => {
    const log = toggleStep(toggleStep({}, DINNER, 'p1', 0), DINNER, 'p2', 1)
    expect(doneSteps(log, DINNER, 'p1')).toEqual([0])
    expect(doneSteps(log, DINNER, 'p2')).toEqual([1])
    expect(doneSteps(log, DINNER, 'p3')).toEqual([])
  })

  test('B-024: 最後に開いていた料理を覚え、開き直すとその料理から出す', () => {
    expect(openedDish({}, DINNER)).toBeNull()
    const log = openDish(toggleStep({}, DINNER, 'p1', 0), DINNER, 'p2')
    expect(openedDish(log, DINNER)).toBe('p2')
    expect(doneSteps(log, DINNER, 'p1')).toEqual([0])
  })

  test('B-025: いただきますをしたら、その枠の線と開いていた料理を消す', () => {
    const lunch = cookingKey(TODAY, 'lunch')
    const log = forgetMeal(openDish(toggleStep(openDish({}, lunch, 'p9'), DINNER, 'p1', 0), DINNER, 'p1'), DINNER)
    expect(doneSteps(log, DINNER, 'p1')).toEqual([])
    expect(openedDish(log, DINNER)).toBeNull()
    expect(openedDish(log, lunch)).toBe('p9')
  })

  test('B-026: 今日でない日の記録は残さない(いただきますせずに日が変わった分も、消える)', () => {
    const yesterday = cookingKey('2026-12-14', 'dinner')
    const log = keepDay(openDish(openDish({}, yesterday, 'p0'), DINNER, 'p1'), TODAY)
    expect(openedDish(log, yesterday)).toBeNull()
    expect(openedDish(log, DINNER)).toBe('p1')
    expect(Object.keys(log)).toEqual([DINNER])
  })

  test('B-027: 開き直したときに読めない記録は、無かったものとして読む', () => {
    const broken = ['', '{', 'null', '[]', '"x"', '1', '{"a":1}', '{"a":{"open":1,"done":{}}}', '{"a":{"open":null}}']
    const more = ['{"a":{"open":null,"done":[]}}', '{"a":{"open":null,"done":{"p":1}}}', '{"a":{"open":null,"done":{"p":["0"]}}}']
    const bad = ['{"a":{"open":null,"done":{}},"b":1}', '{"a":{"open":null,"done":{"p":[-1]}}}', '{"a":{"open":null,"done":{"p":[0.5]}}}', '{"a":{"open":null,"done":null}}']
    for (const raw of [null, ...broken, ...more, ...bad]) expect(readCookingLog(raw)).toEqual({})
  })

  test('B-028: 書いた記録は、そのまま読み戻せる', () => {
    const log = openDish(toggleStep(toggleStep({}, DINNER, 'p1', 0), DINNER, 'p1', 3), DINNER, 'p2')
    expect(readCookingLog(JSON.stringify(log))).toEqual(log)
    expect(readCookingLog('{"a":{"open":"p","done":{}},"b":{"open":null,"done":{"q":[0,1]}}}')).toEqual({
      a: { open: 'p', done: {} },
      b: { open: null, done: { q: [0, 1] } },
    })
  })
})

const run = { seed: 20261222, numRuns: 300 }

const word = fc.stringMatching(/^[ぁ-んァ-ヶ亜-熙]{1,8}$/).filter((w) => !/^(コツ|ポイント)/.test(w))
const meals = [cookingKey(TODAY, 'dinner'), cookingKey(TODAY, 'lunch'), cookingKey('2026-12-14', 'dinner')]
type Op =
  | { kind: 'toggle'; key: string; plan: string; index: number }
  | { kind: 'open'; key: string; plan: string }
  | { kind: 'forget'; key: string }
const op: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant('toggle' as const), key: fc.constantFrom(...meals), plan: fc.constantFrom('p1', 'p2'), index: fc.nat(6) }),
  fc.record({ kind: fc.constant('open' as const), key: fc.constantFrom(...meals), plan: fc.constantFrom('p1', 'p2') }),
  fc.record({ kind: fc.constant('forget' as const), key: fc.constantFrom(...meals) }),
)
function apply(log: CookingLog, o: Op): CookingLog {
  if (o.kind === 'toggle') return toggleStep(log, o.key, o.plan, o.index)
  if (o.kind === 'open') return openDish(log, o.key, o.plan)
  return forgetMeal(log, o.key)
}

describe('番組に出るシェフ(B)', () => {
  test('B-029: 料理ごとに料理長の1人が出て、同じ予定なら何度開いても同じ料理長', () => {
    expect(guestChef('plan-1')).toMatch(/^head-/)
    expect(guestChef('plan-1')).toBe(guestChef('plan-1'))
  })

  test('B-030: 料理長は8人とも出番がある', () => {
    const ids = Array.from({ length: 8 }, (_, i) => String.fromCodePoint(97 + i))
    expect(new Set(ids.map(guestChef)).size).toBe(8)
    expect(ids.map(guestChef).every((form) => form.startsWith('head-'))).toBe(true)
  })
})

describe('プロパティ(P)', () => {
  test('P-001: 番号つきで1行に書いても、1行ずつ書いても、番号なしで1行ずつ書いても、手順は同じ', () => {
    fc.assert(
      fc.property(fc.array(word, { minLength: 2, maxLength: 12 }), (steps) => {
        const inline = steps.map((s, i) => `${i + 1}. ${s}`).join(' ')
        const lines = steps.map((s, i) => `${i + 1}. ${s}`).join('\n')
        expect(readRecipe(inline).steps).toEqual(steps)
        expect(readRecipe(lines).steps).toEqual(steps)
        expect(readRecipe(steps.join('\n')).steps).toEqual(steps)
      }),
      run,
    )
  })

  test('P-002: どんな作り方でも、空の手順や空のコツは出さない', () => {
    fc.assert(
      fc.property(fc.string({ unit: fc.constantFrom('1', '.', ' ', '\n', '。', '①', '【', '・', 'コツ：', 'by ', 'あ') }), (memo) => {
        const { steps, tips } = readRecipe(memo)
        for (const text of [...steps, ...tips]) expect(text.trim()).toBe(text)
        for (const text of [...steps, ...tips]) expect(text).not.toBe('')
      }),
      run,
    )
  })

  test('P-003: どんな押し方の並びのあとでも、同じ手順を2回押せば元に戻り、ほかの枠の記録は変わらない', () => {
    fc.assert(
      fc.property(fc.array(op, { maxLength: 30 }), op, (ops, o) => {
        const log = ops.reduce(apply, {} as CookingLog)
        if (o.kind === 'toggle') {
          const twice = apply(apply(log, o), o)
          expect([...doneSteps(twice, o.key, o.plan)].sort()).toEqual([...doneSteps(log, o.key, o.plan)].sort())
        }
        const after = apply(log, o)
        for (const key of meals.filter((k) => k !== o.key)) expect(after[key]).toEqual(log[key])
      }),
      run,
    )
  })

  test('P-004: どんな押し方の並びのあとでも、記録は読み戻せ、今日だけ残すと今日の枠しか残らない', () => {
    fc.assert(
      fc.property(fc.array(op, { maxLength: 30 }), (ops) => {
        const log = ops.reduce(apply, {} as CookingLog)
        expect(readCookingLog(JSON.stringify(log))).toEqual(log)
        const kept = keepDay(log, TODAY)
        for (const key of Object.keys(kept)) expect(key.startsWith(`${TODAY}|`)).toBe(true)
        for (const key of meals.filter((k) => k.startsWith(`${TODAY}|`))) expect(kept[key]).toEqual(log[key])
      }),
      run,
    )
  })

  test('P-005: 進み具合の線の数は、手順の数を超えない', () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.nat(10)), fc.nat(8), (done, count) => {
        const label = progressLabel(done, count)
        if (label === '') return
        const [n, total] = label.split('/').map(Number)
        expect(total).toBe(count)
        expect(n).toBeLessThanOrEqual(count)
        expect(n).toBeGreaterThan(0)
      }),
      run,
    )
  })
})
