import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { type Ingredient, parseIngredientList } from './ingredients'
import { isGroundedIn, needsReading, readExtracted, readIngredientText } from './ingredient-reading'

const answer = (ingredients: unknown) => async () => JSON.stringify({ ingredients })
const quotaOut = async () => {
  throw new Error('4006: you have used up your daily free allocation of 10,000 neurons')
}

describe('振る舞い(B)', () => {
  test('B-001: 1つの材料を1行で打っただけなら(うしろに改行がついていても)、LLM に読ませずルールのパーサーで分ける', () => {
    expect(needsReading('豚バラ肉 200g')).toBe(false)
    expect(needsReading('鶏むね肉')).toBe(false)
    expect(needsReading('  豚バラ肉 200g\n')).toBe(false)
  })

  test('B-002: 量の分数(「1/3本」)は、材料の区切りとみなさない', () => {
    expect(needsReading('にんじん 1/3本')).toBe(false)
  })

  test('B-003: 何行も貼った文は LLM に読ませる', () => {
    expect(needsReading('ピーマン 4個\nツナ缶 1缶')).toBe(true)
  })

  test('B-004: 1行に「／」「/」「、」「,」「・」「。」「;」で並べた文は LLM に読ませる', () => {
    for (const text of [
      'じゃがいも 小3〜4個／塩昆布 2つまみ',
      'マヨネーズ 大さじ1 / バター 小さじ1',
      '卵/牛乳',
      '水 600cc、白だし 大さじ3',
      '水 600cc,白だし 大さじ3',
      '塩・こしょう 適量',
      '卵を2個。牛乳を少し',
      '卵 2個; 牛乳 100ml',
    ]) {
      expect(needsReading(text), text).toBe(true)
    }
  })

  test('B-005: 「各」でまとめた量(「しょうゆ・酢 各大さじ1」)は LLM に読ませる', () => {
    expect(needsReading('しょうゆ 各大さじ1')).toBe(true)
  })

  test('B-006: LLM が返した材料をそのまま行にし、単位の書き方はルールのパーサーとそろえる(cc は ml)', async () => {
    const result = await readIngredientText(
      'じゃがいも 小3〜4個／水 600cc／塩 少々',
      answer([
        { name: 'じゃがいも', amount: 4, unit: '個' },
        { name: '水', amount: 600, unit: 'cc' },
        { name: '塩', amount: null, unit: '少々' },
      ]),
    )
    expect(result).toEqual({
      ok: true,
      ingredients: [
        { name: 'じゃがいも', amount: 4, unit: '個' },
        { name: '水', amount: 600, unit: 'ml' },
        { name: '塩', amount: null, unit: '少々' },
      ],
    })
  })

  test('B-007: LLM が材料は無いと答えたら、行は足さない', async () => {
    expect(await readIngredientText('今日は寒かった。', answer([]))).toEqual({ ok: true, ingredients: [] })
  })

  test('B-008: 返事がコードの囲み(```json)で包まれていても、配列だけでも読む', () => {
    expect(readExtracted('```json\n{"ingredients":[{"name":"卵","amount":2,"unit":"個"}]}\n```')).toEqual([
      { name: '卵', amount: 2, unit: '個' },
    ])
    expect(readExtracted('```\n[{"name":"卵","amount":2,"unit":"個"}]```')).toEqual([{ name: '卵', amount: 2, unit: '個' }])
    expect(readExtracted([{ name: '卵', amount: 2, unit: '個' }])).toEqual([{ name: '卵', amount: 2, unit: '個' }])
  })

  test('B-009: LLM が失敗したら(無料枠切れ・時間切れなど)、行は足さない(ルールのパーサーで崩れた行を作らない)', async () => {
    expect(await readIngredientText('じゃがいも 小3〜4個／塩昆布 2つまみ', quotaOut)).toEqual({ ok: false, reason: 'failed' })
  })

  test('B-010: 読めない返事・形の違う返事・材料の行にできない値が混じった返事は、全部捨てて行は足さない', async () => {
    for (const raw of [
      'すみません',
      '{"items":[]}',
      'null',
      '"卵"',
      JSON.stringify({ ingredients: [{ name: '卵', amount: 2, unit: '個' }, { name: 'あ'.repeat(51), amount: null, unit: null }] }),
      JSON.stringify({ ingredients: [{ name: '卵', amount: 1e9, unit: '個' }] }),
    ]) {
      expect(await readIngredientText('卵 2個', async () => raw), raw).toEqual({ ok: false, reason: 'unreadable' })
      expect(readExtracted(raw), raw).toBeNull()
    }
  })

  test('B-011: 貼った文に無い材料を LLM が返したら(作り話)、返事を全部捨てて行は足さない', async () => {
    const text = '卵 2個／牛乳 100ml'
    expect(await readIngredientText(text, answer([{ name: '卵', amount: 2, unit: '個' }, { name: '砂糖', amount: 10, unit: 'g' }]))).toEqual({
      ok: false,
      reason: 'ungrounded',
    })
  })

  test('B-012: 量の数が貼った文の中の数から読めなければ(作り話)、返事を全部捨てて行は足さない', async () => {
    for (const amount of [3, 0.5, 1, 50]) {
      expect(await readIngredientText('卵 2個／牛乳 100ml', answer([{ name: '卵', amount, unit: '個' }])), String(amount)).toEqual({
        ok: false,
        reason: 'ungrounded',
      })
    }
  })

  test('B-013: 文の中の書き方を直した数(分数・「1と1/2」・「4分の1」・「半」・「ひとつまみ」・漢数字・幅の多い方)は、文の中にある数とみなす', () => {
    const cases: [string, Ingredient][] = [
      ['にんじん 1/3本、玉ねぎ 2個', { name: 'にんじん', amount: 1 / 3, unit: '本' }],
      ['めんつゆ 大さじ1と1/2、水 1カップ', { name: 'めんつゆ', amount: 1.5, unit: '大さじ' }],
      ['しょうゆ 大さじ1 1/2・砂糖 少々', { name: 'しょうゆ', amount: 1.5, unit: '大さじ' }],
      ['キャベツ4分の1、ハム 3枚', { name: 'キャベツ', amount: 0.25, unit: '個' }],
      ['玉ねぎ 半分、卵 2個', { name: '玉ねぎ', amount: 0.5, unit: '個' }],
      ['塩昆布 ひとつまみ、卵 2個', { name: '塩昆布', amount: 1, unit: 'つまみ' }],
      ['卵 二個、牛乳 少し', { name: '卵', amount: 2, unit: '個' }],
      ['じゃがいも 小3〜4個／バター 10g', { name: 'じゃがいも', amount: 4, unit: '個' }],
      ['水 600cc、白だし 大さじ3', { name: '水', amount: 600, unit: 'ml' }],
      ['オリーブオイル 大さじ1.5、塩 少々', { name: 'オリーブオイル', amount: 1.5, unit: '大さじ' }],
      ['めんつゆ 大さじ1 と 1/2、水 3カップ', { name: 'めんつゆ', amount: 1.5, unit: '大さじ' }],
      ['しょうゆ 大さじ1  1/2、水 3カップ', { name: 'しょうゆ', amount: 1.5, unit: '大さじ' }],
    ]
    for (const [text, ingredient] of cases) expect(isGroundedIn(text, [ingredient]), text).toBe(true)
  })

  test('B-014: 数は何桁でも同じように読む', () => {
    const cases: [string, number][] = [
      ['小麦粉 12と10/20カップ', 12.5],
      ['小麦粉 12 10/20カップ', 12.5],
      ['小麦粉 25/10カップ', 2.5],
      ['小麦粉 10分の25カップ', 2.5],
      ['小麦粉 1.25kg', 1.25],
    ]
    for (const [text, amount] of cases) {
      expect(isGroundedIn(`${text}、水 3カップ`, [{ name: '小麦粉', amount, unit: 'カップ' }]), text).toBe(true)
    }
  })

  test('B-015: 名前は、全角・半角の違いと空白を無視して文の中にあればよい', () => {
    expect(isGroundedIn('ツナ 缶 1缶、ＡＢＣ スープ 1袋', [{ name: 'ツナ缶', amount: 1, unit: '缶' }, { name: 'ABCスープ', amount: 1, unit: '袋' }])).toBe(true)
  })
})

const run = { seed: 20261216, numRuns: 300 }
const reply = fc.oneof(
  fc.string(),
  fc.json(),
  fc.jsonValue(),
  fc
    .array(fc.record({ name: fc.string(), amount: fc.option(fc.double()), unit: fc.option(fc.string()) }))
    .map((ingredients) => JSON.stringify({ ingredients })),
)

describe('プロパティ(P)', () => {
  test('P-001: LLM がどんな返事をしても、足す行は材料の表に保存できる形で、名前はどれも貼った文の中にある', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), reply, async (text, raw) => {
        const result = await readIngredientText(text, async () => raw)
        if (!result.ok) return
        expect(parseIngredientList(result.ingredients)).toEqual({ ok: true, value: result.ingredients })
        for (const i of result.ingredients) expect(text.normalize('NFKC').replace(/\s+/g, '')).toContain(i.name.normalize('NFKC').replace(/\s+/g, ''))
      }),
      run,
    )
  })

  test('P-002: LLM が失敗したら、どんな文でも行は1つも足さない', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), async (text) => {
        expect(await readIngredientText(text, quotaOut)).toEqual({ ok: false, reason: 'failed' })
      }),
      run,
    )
  })

  test('P-003: 貼った文の中の材料名と数だけを使った返事は、捨てずに行にする', async () => {
    const piece = fc.record({
      name: fc.constantFrom('卵', '牛乳', 'にんじん', '鶏むね肉', 'しょうゆ'),
      amount: fc.integer({ min: 1, max: 999 }),
      unit: fc.constantFrom('個', 'ml', '本', 'g', '大さじ'),
    })
    await fc.assert(
      fc.asyncProperty(fc.uniqueArray(piece, { minLength: 1, maxLength: 5, selector: (p) => p.name }), async (pieces) => {
        const text = pieces.map((p) => `${p.name} ${p.amount}${p.unit}`).join('／')
        expect(await readIngredientText(text, answer(pieces))).toEqual({ ok: true, ingredients: pieces })
      }),
      run,
    )
  })
})
