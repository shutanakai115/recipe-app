import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { needsReading, readExtracted, readIngredientText } from './ingredient-reading'
import { parseIngredientList, parseIngredientText } from './ingredients'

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
      source: 'ai',
      ingredients: [
        { name: 'じゃがいも', amount: 4, unit: '個' },
        { name: '水', amount: 600, unit: 'ml' },
        { name: '塩', amount: null, unit: '少々' },
      ],
    })
  })

  test('B-007: LLM が材料は無いと答えたら、行は足さない', async () => {
    expect(await readIngredientText('今日は寒かった。', answer([]))).toEqual({ source: 'ai', ingredients: [] })
  })

  test('B-008: 返事がコードの囲み(```json)で包まれていても、配列だけでも読む', () => {
    expect(readExtracted('```json\n{"ingredients":[{"name":"卵","amount":2,"unit":"個"}]}\n```')).toEqual([
      { name: '卵', amount: 2, unit: '個' },
    ])
    expect(readExtracted('```\n[{"name":"卵","amount":2,"unit":"個"}]```')).toEqual([{ name: '卵', amount: 2, unit: '個' }])
    expect(readExtracted([{ name: '卵', amount: 2, unit: '個' }])).toEqual([{ name: '卵', amount: 2, unit: '個' }])
  })

  test('B-009: LLM が失敗したら(無料枠切れ・時間切れなど)、ルールのパーサーで分ける', async () => {
    expect(await readIngredientText('卵 2個\n塩 少々', quotaOut)).toEqual({
      source: 'rules',
      ingredients: [
        { name: '卵', amount: 2, unit: '個' },
        { name: '塩', amount: null, unit: '少々' },
      ],
    })
  })

  test('B-010: 読めない返事・形の違う返事・材料の行にできない値が混じった返事は、全部捨ててルールのパーサーで分ける', async () => {
    for (const raw of [
      'すみません',
      '{"items":[]}',
      'null',
      '"卵"',
      JSON.stringify({ ingredients: [{ name: '卵', amount: 2, unit: '個' }, { name: 'あ'.repeat(51), amount: null, unit: null }] }),
      JSON.stringify({ ingredients: [{ name: '卵', amount: 1e9, unit: '個' }] }),
    ]) {
      expect(await readIngredientText('卵 2個', async () => raw), raw).toEqual({
        source: 'rules',
        ingredients: [{ name: '卵', amount: 2, unit: '個' }],
      })
      expect(readExtracted(raw), raw).toBeNull()
    }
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
  test('P-001: LLM がどんな返事をしても、足す行は材料の表に保存できる形になる', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), reply, async (text, raw) => {
        const { ingredients } = await readIngredientText(text, async () => raw)
        expect(parseIngredientList(ingredients)).toEqual({ ok: true, value: ingredients })
      }),
      run,
    )
  })

  test('P-002: LLM が失敗したときの行は、ルールのパーサーだけで分けた行と同じ', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), async (text) => {
        expect(await readIngredientText(text, quotaOut)).toEqual({ source: 'rules', ingredients: parseIngredientText(text) })
      }),
      run,
    )
  })
})
