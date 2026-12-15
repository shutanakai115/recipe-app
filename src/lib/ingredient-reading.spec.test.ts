import fc from 'fast-check'
import { describe, expect, test, vi } from 'vitest'
import { INGREDIENT_TEXT_MAX, isGroundedIn, needsReading, readExtracted, readIngredientText, splitIngredientText } from './ingredient-reading'
import { ReadLimitError } from './read-quota'
import { type Ingredient, parseIngredientList, parseIngredientText } from './ingredients'

const answer = (ingredients: unknown) => async () => JSON.stringify({ ingredients })
const quotaOut = async () => {
  throw new Error('4006: you have used up your daily free allocation of 10,000 neurons')
}
const row = (name: string, amount: number | null, unit: string | null): Ingredient => ({ name, amount, unit })

describe('振る舞い(B)', () => {
  test('B-001: 1つの材料を1行で打っただけなら(うしろに改行がついていても)、LLM に読ませずルールのパーサーで分ける', () => {
    for (const text of ['豚バラ肉 200g', '鶏むね肉', '  豚バラ肉 200g\n', 'じゃがいも 3〜4個', 'じゃがいも 3 〜 4個', 'じゃがいも 3~4個', 'めんつゆ 大さじ1と1/2', 'めんつゆ 大さじ1 と 1/2', 'しょうゆ 大さじ1 1/2', 'バター 12.5g', 'とり肉 300g']) {
      expect(needsReading(text), text).toBe(false)
    }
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

  test('B-006: 区切りが無くても、量が2つ以上ある1行や「と」でつないだ1行は LLM に読ませる', () => {
    for (const text of ['卵 2個 牛乳 100ml', '卵2個と牛乳100ml', '卵と牛乳', '鶏もも肉 1枚(300g)', '卵 1/2個 牛乳 1と1/2カップ', '卵 1.5個 牛乳 1〜2カップ']) {
      expect(needsReading(text), text).toBe(true)
    }
  })

  test('B-007: LLM が返した材料をそのまま行にし、単位の書き方はルールのパーサーとそろえる(cc は ml)', async () => {
    const result = await readIngredientText(
      'じゃがいも 小3〜4個／水 600cc／塩 少々',
      answer([row('じゃがいも', 4, '個'), row('水', 600, 'cc'), row('塩', null, '少々')]),
    )
    expect(result).toEqual({
      ok: true,
      ingredients: [row('じゃがいも', 4, '個'), row('水', 600, 'ml'), row('塩', null, '少々')],
      fromText: [],
      discarded: [],
    })
  })

  test('B-008: LLM が材料は無いと答えたら、行は足さない', async () => {
    expect(await readIngredientText('今日は寒かった。', answer([]))).toEqual({ ok: true, ingredients: [], fromText: [], discarded: [] })
  })

  test('B-009: 返事がコードの囲み(```json)で包まれていても、配列だけでも読む', () => {
    expect(readExtracted('```json\n{"ingredients":[{"name":"卵","amount":2,"unit":"個"}]}\n```')).toEqual([row('卵', 2, '個')])
    expect(readExtracted('```\n[{"name":"卵","amount":2,"unit":"個"}]```')).toEqual([row('卵', 2, '個')])
    expect(readExtracted([{ name: '卵', amount: 2, unit: '個' }])).toEqual([row('卵', 2, '個')])
  })

  test('B-010: LLM が失敗したら(無料枠切れ・時間切れなど)、行は足さない(ルールのパーサーで崩れた行を作らない)', async () => {
    expect(await readIngredientText('じゃがいも 小3〜4個／塩昆布 2つまみ', quotaOut)).toEqual({ ok: false, reason: 'failed' })
  })

  test('B-011: 読めない返事・形の違う返事・材料の行にできない値が混じった返事は、全部捨てて行は足さない', async () => {
    for (const raw of [
      'すみません',
      '{"items":[]}',
      'null',
      '"卵"',
      JSON.stringify({ ingredients: [row('卵', 2, '個'), row('あ'.repeat(51), null, null)] }),
      JSON.stringify({ ingredients: [row('卵', 1e9, '個')] }),
    ]) {
      expect(await readIngredientText('卵 2個', async () => raw), raw).toEqual({ ok: false, reason: 'unreadable' })
      expect(readExtracted(raw), raw).toBeNull()
    }
  })

  test('B-012: 名前・量の数・単位が、貼った文の同じ区切り(行・「／」「、」「。」)の中にそろっていない行は、その区切りの文をルールのパーサーで分けた行に置きかえて知らせる', async () => {
    const text = '塩昆布 2つまみ／卵 3個'
    expect(await readIngredientText(text, answer([row('塩昆布', 2, 'つまみ'), row('卵', 2, '個')]))).toEqual({
      ok: true,
      ingredients: [row('塩昆布', 2, 'つまみ'), row('卵', 3, '個')],
      fromText: ['卵'],
      discarded: [],
    })
  })

  test('B-013: 文のどこにも無い名前の行(作り話)や、もうほかの行にした区切りの中の名前の行(「塩昆布」の中の「塩」)は、足さずに知らせる', async () => {
    expect(await readIngredientText('卵 2個／牛乳 100ml', answer([row('卵', 2, '個'), row('砂糖', 10, 'g')]))).toEqual({
      ok: true,
      ingredients: [row('卵', 2, '個')],
      fromText: [],
      discarded: ['砂糖'],
    })
    expect(await readIngredientText('塩昆布 2つまみ／卵 3個', answer([row('塩', 3, '個'), row('塩昆布', 2, 'つまみ')]))).toEqual({
      ok: true,
      ingredients: [row('塩昆布', 2, 'つまみ')],
      fromText: [],
      discarded: ['塩'],
    })
    expect(await readIngredientText('卵 2個／牛乳 100ml', answer([row('卵', 1, '個'), row('卵', 3, '個')]))).toEqual({
      ok: true,
      ingredients: [row('卵', 2, '個')],
      fromText: ['卵'],
      discarded: ['卵'],
    })
  })

  test('B-014: 返した行がどれも文に無い名前なら、行は足さない', async () => {
    for (const ingredient of [row('ハム', 2, '個'), row('砂糖', 10, 'g')]) {
      expect(await readIngredientText('卵 2個／牛乳 100ml', answer([ingredient])), JSON.stringify(ingredient)).toEqual({
        ok: false,
        reason: 'ungrounded',
      })
    }
  })

  test('B-015: 量や単位を読み違えた行は、文に書いてある量で入る', async () => {
    for (const ingredient of [row('卵', 3, '個'), row('卵', 0.5, '個'), row('卵', 1, '個'), row('卵', 100, '個'), row('卵', 2, '本')]) {
      expect(await readIngredientText('卵 2個／牛乳 100ml', answer([ingredient])), JSON.stringify(ingredient)).toEqual({
        ok: true,
        ingredients: [row('卵', 2, '個')],
        fromText: ['卵'],
        discarded: [],
      })
    }
  })

  test('B-016: 文の中の書き方を直した数(分数・「1と1/2」・「4分の1」・「半」・かなの数・漢数字・幅の多い方)は、文の中にある数とみなす', () => {
    const cases: [string, Ingredient][] = [
      ['にんじん 1/3本', row('にんじん', 0.33, '本')],
      ['めんつゆ 大さじ1と1/2', row('めんつゆ', 1.5, '大さじ')],
      ['めんつゆ 大さじ1 と 1/2', row('めんつゆ', 1.5, '大さじ')],
      ['しょうゆ 大さじ1  1/2', row('しょうゆ', 1.5, '大さじ')],
      ['キャベツ4分の1玉', row('キャベツ', 0.25, '玉')],
      ['玉ねぎ 半玉', row('玉ねぎ', 0.5, '玉')],
      ['塩昆布 ひとつまみ', row('塩昆布', 1, 'つまみ')],
      ['にんにく ふたかけ', row('にんにく', 2, 'かけ')],
      ['卵 みっつ', row('卵', 3, null)],
      ['卵 よっつ', row('卵', 4, null)],
      ['卵 いつつ', row('卵', 5, null)],
      ['卵 二個', row('卵', 2, '個')],
      ['豚肉 二十g', row('豚肉', 20, 'g')],
      ['豚肉 十五g', row('豚肉', 15, 'g')],
      ['豚肉 十g', row('豚肉', 10, 'g')],
      ['豚肉 九十九g', row('豚肉', 99, 'g')],
      ['じゃがいも 小3〜4個', row('じゃがいも', 4, '個')],
      ['オリーブオイル 大さじ1.5', row('オリーブオイル', 1.5, '大さじ')],
    ]
    for (const [segment, ingredient] of cases) expect(isGroundedIn(segment, ingredient), segment).toBe(true)
  })

  test('B-017: 数は何桁でも同じように読む', () => {
    const cases: [string, number][] = [
      ['小麦粉 12と10/20カップ', 12.5],
      ['小麦粉 12 10/20カップ', 12.5],
      ['小麦粉 25/10カップ', 2.5],
      ['小麦粉 10分の25カップ', 2.5],
      ['小麦粉 1.25カップ', 1.25],
    ]
    for (const [segment, amount] of cases) expect(isGroundedIn(segment, row('小麦粉', amount, 'カップ')), segment).toBe(true)
  })

  test('B-018: 単位は書き方の揺れ(cc と ml、大 と 大さじ、L と l)を同じとみなし、文に無い単位を足した行は外す', () => {
    expect(isGroundedIn('水 600cc', row('水', 600, 'ml'))).toBe(true)
    expect(isGroundedIn('砂糖 大1', row('砂糖', 1, '大さじ'))).toBe(true)
    expect(isGroundedIn('水 1.5l', row('水', 1.5, 'L'))).toBe(true)
    expect(isGroundedIn('塩 少々', row('塩', null, '少々'))).toBe(true)
    expect(isGroundedIn('卵 2', row('卵', 2, '個'))).toBe(false)
    expect(isGroundedIn('卵 2個', row('卵', 2, null))).toBe(true)
  })

  test('B-019: 名前は、全角・半角の違いと空白を無視して区切りの中にあればよい', () => {
    expect(isGroundedIn('ツナ 缶 1缶', row('ツナ缶', 1, '缶'))).toBe(true)
    expect(isGroundedIn('ＡＢＣ スープ 1袋', row('ABCスープ', 1, '袋'))).toBe(true)
  })

  test('B-020: レシピサイトの材料欄のように名前と量が別の行でも、量だけの行はすぐ上の名前の行と同じ区切りとみなす', async () => {
    const text = '材料(2人前)\n豚バラ肉\n200g\n(A)しょうゆ\n大さじ2\n塩\n少々\n卵\n2個'
    expect(
      await readIngredientText(text, answer([row('豚バラ肉', 200, 'g'), row('しょうゆ', 2, '大さじ'), row('塩', null, '少々'), row('卵', 2, '個')])),
    ).toEqual({
      ok: true,
      ingredients: [row('豚バラ肉', 200, 'g'), row('しょうゆ', 2, '大さじ'), row('塩', null, '少々'), row('卵', 2, '個')],
      fromText: [],
      discarded: [],
    })
  })

  test('B-021: 量だけの行は、数字か「大さじ」「小さじ」「大」「小」「カップ」と数字で始まる行と、「少々」「適量」「適宜」「少量」「お好みで」だけの行(行の前後の空白は見ない)', async () => {
    const text = '2個 卵\n豚バラ肉\n  200g\nしょうゆ\n大さじ 2\nみりん\n小1\n牛乳\nカップ1\n塩\n適量\nこしょう\n適宜\n砂糖\n少量\nねぎ\nお好みで'
    const rows = [
      row('卵', 2, '個'),
      row('豚バラ肉', 200, 'g'),
      row('しょうゆ', 2, '大さじ'),
      row('みりん', 1, '小さじ'),
      row('牛乳', 1, 'カップ'),
      row('塩', null, '適量'),
      row('こしょう', null, '適宜'),
      row('砂糖', null, '少量'),
      row('ねぎ', null, 'お好みで'),
    ]
    expect(await readIngredientText(text, answer(rows))).toEqual({ ok: true, ingredients: rows, fromText: [], discarded: [] })
  })

  test('B-022: 名前の入った行(「にんじん 1本」「小松菜 1束」「玉ねぎ 1個 みじん切り」)や、少々のあとに続く行は、上の名前だけの行とつながない', async () => {
    const cases: [string, Ingredient][] = [
      ['にんじん 1本', row('豚バラ肉', 1, '本')],
      ['小松菜 1束', row('豚バラ肉', 1, '束')],
      ['玉ねぎ 1個 みじん切り', row('豚バラ肉', 1, '個')],
      ['少々 ずつ', row('豚バラ肉', null, '少々')],
    ]
    for (const [next, answered] of cases) {
      expect(await readIngredientText(`豚バラ肉\n${next}`, answer([answered])), next).toEqual({
        ok: true,
        ingredients: [row('豚バラ肉', null, null)],
        fromText: ['豚バラ肉'],
        discarded: [],
      })
    }
  })

  test('B-023: 名前と量が別の行の材料を読み違えたら、2行をつないだ文から分けた行に置きかえる', async () => {
    const text = '豚バラ肉\n200g\n玉ねぎ 1個'
    expect(await readIngredientText(text, answer([row('豚バラ肉', 300, 'g'), row('玉ねぎ', 1, '個')]))).toEqual({
      ok: true,
      ingredients: [row('豚バラ肉', 200, 'g'), row('玉ねぎ', 1, '個')],
      fromText: ['豚バラ肉'],
      discarded: [],
    })
  })

  test('B-024: 分数の「/」は区切りとみなさず、「／」で並べた中の分数も読む', async () => {
    for (const text of ['にんじん 1/3本／玉ねぎ 2個', '玉ねぎ 2個/にんじん 1/3本', 'にんじん 1/3本/玉ねぎ']) {
      const result = await readIngredientText(text, answer([row('にんじん', 0.33, '本')]))
      expect(result, text).toEqual({ ok: true, ingredients: [row('にんじん', 0.33, '本')], fromText: [], discarded: [] })
    }
    expect(await readIngredientText('卵2/牛乳 3本', answer([row('卵', 3, '本')]))).toEqual({
      ok: true,
      ingredients: [row('卵', 2, null)],
      fromText: ['卵'],
      discarded: [],
    })
  })

  test('B-025: 名前と量が別の行でも、上の行の量を下の材料に取り違えた行は、その材料の行の文で入る', async () => {
    const text = '豚バラ肉\n200g\n玉ねぎ 1個'
    expect(await readIngredientText(text, answer([row('豚バラ肉', 200, 'g'), row('玉ねぎ', 200, 'g')]))).toEqual({
      ok: true,
      ingredients: [row('豚バラ肉', 200, 'g'), row('玉ねぎ', 1, '個')],
      fromText: ['玉ねぎ'],
      discarded: [],
    })
  })

  test('B-026: 読み違えた行が何か所あっても、それぞれの区切りから分けた行に置きかえ、返事の順に並べる', async () => {
    const text = '卵 2個 ／ 牛乳 100ml／ハム 3枚'
    expect(await readIngredientText(text, answer([row('卵', 1, '個'), row('牛乳', 200, 'ml'), row('ハム', 3, '枚')]))).toEqual({
      ok: true,
      ingredients: [row('卵', 2, '個'), row('牛乳', 100, 'ml'), row('ハム', 3, '枚')],
      fromText: ['卵', '牛乳'],
      discarded: [],
    })
  })

  test('B-027: LLM を使わない呼び方(CSV の取り込み)では、何行の文も LLM を呼ばずにルールのパーサーで1行ずつ分ける', async () => {
    const text = '豚バラ肉 200g\nしょうゆ 大さじ2\n塩 少々'
    expect(await splitIngredientText(text, null)).toEqual({ ok: true, ingredients: parseIngredientText(text), fromText: [], discarded: [] })
    expect(parseIngredientText(text)).toHaveLength(3)
  })

  test('B-028: LLM を使う呼び方でも、1つの材料を1行で打っただけなら LLM を呼ばない', async () => {
    const ask = vi.fn(answer([row('砂糖', 10, 'g')]))
    expect(await splitIngredientText('豚バラ肉 200g', ask)).toEqual({ ok: true, ingredients: [row('豚バラ肉', 200, 'g')], fromText: [], discarded: [] })
    expect(ask).not.toHaveBeenCalled()
  })

  test('B-029: LLM を使う呼び方で、何行もある文は LLM に読ませ、返事を貼った文と突き合わせて行にする', async () => {
    const ask = vi.fn(answer([row('卵', 2, '個'), row('砂糖', 10, 'g')]))
    expect(await splitIngredientText('卵 2個\n牛乳 100ml', ask)).toEqual({ ok: true, ingredients: [row('卵', 2, '個')], fromText: [], discarded: ['砂糖'] })
    expect(ask).toHaveBeenCalledWith('卵 2個\n牛乳 100ml')
  })

  test('B-030: LLM に読ませる文が4000文字を超えたら、LLM を呼ばずに断る', async () => {
    const ask = vi.fn(answer([]))
    const line = '卵 2個\n'
    const atMax = line.repeat(INGREDIENT_TEXT_MAX / line.length)
    expect(await splitIngredientText(`${atMax}卵`, ask)).toEqual({ ok: false, reason: 'tooLong' })
    expect(ask).not.toHaveBeenCalled()
    await splitIngredientText(atMax, ask)
    expect(ask).toHaveBeenCalledOnce()
  })

  test('B-031: AI を呼ぶ回数の上限に当たったら、行は足さず、1分と1日のどちらの上限かを返す', async () => {
    const limited = (limit: 'minute' | 'day') => async () => {
      throw new ReadLimitError(limit)
    }
    expect(await readIngredientText('卵 2個\n牛乳 100ml', limited('minute'))).toEqual({ ok: false, reason: 'minuteLimit' })
    expect(await readIngredientText('卵 2個\n牛乳 100ml', limited('day'))).toEqual({ ok: false, reason: 'dayLimit' })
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
const compact = (text: string) => text.normalize('NFKC').replace(/\s/g, '')

describe('プロパティ(P)', () => {
  test('P-001: LLM がどんな返事をしても、足す行は材料の表に保存できる形で、名前はどれも貼った文の中にある', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), reply, async (text, raw) => {
        const result = await readIngredientText(text, async () => raw)
        if (!result.ok) return
        expect(parseIngredientList(result.ingredients)).toEqual({ ok: true, value: result.ingredients })
        for (const i of result.ingredients) expect(compact(text)).toContain(compact(i.name))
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

  const piece = fc.record({
    name: fc.constantFrom('卵', '牛乳', 'にんじん', '鶏むね肉', 'しょうゆ'),
    amount: fc.integer({ min: 1, max: 999 }),
    unit: fc.constantFrom('個', 'ml', '本', 'g', '大さじ'),
  })
  const pieces = fc.uniqueArray(piece, { minLength: 2, maxLength: 5, selector: (p) => p.name })
  const write = (p: Ingredient) => (p.unit === '大さじ' ? `${p.name} 大さじ${p.amount}` : `${p.name} ${p.amount}${p.unit}`)

  test('P-003: 貼った文の中の材料をそのとおりに返した返事は、1行も外さずに行にする', async () => {
    await fc.assert(
      fc.asyncProperty(pieces, fc.constantFrom('／', '、', '\n'), async (ps, separator) => {
        const text = ps.map(write).join(separator)
        expect(await readIngredientText(text, answer(ps))).toEqual({ ok: true, ingredients: ps, fromText: [], discarded: [] })
      }),
      run,
    )
  })

  test('P-004: 返事の行は、そのまま足すか、文から分けた行に置きかえるか、足さずに知らせるかのどれかになる(黙って消える行は無い)', async () => {
    await fc.assert(
      fc.asyncProperty(pieces, fc.array(piece, { maxLength: 5 }), async (ps, answered) => {
        const text = ps.map(write).join('／')
        const result = await readIngredientText(text, answer(answered))
        const read = readExtracted(JSON.stringify({ ingredients: answered }))!
        if (!result.ok) {
          expect(result.reason).toBe('ungrounded')
          return
        }
        for (const r of read) {
          const kept = result.ingredients.some((i) => i.name === r.name && i.amount === r.amount && i.unit === r.unit)
          expect(kept || result.fromText.includes(r.name) || result.discarded.includes(r.name), r.name).toBe(true)
        }
      }),
      run,
    )
  })
})
