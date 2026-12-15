import { describe, expect, test } from 'vitest'
import { needsReading, readExtracted, readIngredientText } from './ingredient-reading'

describe('needsReading', () => {
  test.each([
    ['豚バラ肉 200g', false],
    ['にんじん 1/3本', false],
    ['鶏むね肉', false],
    ['じゃがいも 小3〜4個／塩昆布 2つまみ', true],
    ['マヨネーズ 大さじ1 / バター 小さじ1', true],
    ['塩・こしょう 適量', true],
    ['しょうゆ 各大さじ1', true],
    ['水 600cc、白だし 大さじ3', true],
    ['ピーマン 4個\nツナ缶 1缶', true],
  ])('%s → %s', (text, expected) => {
    expect(needsReading(text)).toBe(expected)
  })
})

describe('readExtracted', () => {
  test('JSON の文字から材料を読み、単位の書き方をそろえる', () => {
    const raw = '{"ingredients":[{"name":"水","amount":600,"unit":"cc"},{"name":"塩","amount":null,"unit":"少々"}]}'
    expect(readExtracted(raw)).toEqual([
      { name: '水', amount: 600, unit: 'ml' },
      { name: '塩', amount: null, unit: '少々' },
    ])
  })

  test('コードの囲みがついた返事も読む', () => {
    expect(readExtracted('```json\n{"ingredients":[{"name":"卵","amount":2,"unit":"個"}]}\n```')).toEqual([
      { name: '卵', amount: 2, unit: '個' },
    ])
  })

  test('材料が無ければ空の配列', () => {
    expect(readExtracted('{"ingredients":[]}')).toEqual([])
  })

  test.each([['JSON でない'], ['{"items":[]}'], ['{"ingredients":[{"name":"' + 'あ'.repeat(51) + '"}]}']])(
    '形が違う・長すぎる返事は null: %s',
    (raw) => {
      expect(readExtracted(raw)).toBeNull()
    },
  )
})

describe('readIngredientText', () => {
  const text = 'じゃがいも 小3〜4個／塩昆布 2つまみ'

  test('LLM の返事を使う', async () => {
    const result = await readIngredientText(text, async () =>
      JSON.stringify({ ingredients: [{ name: 'じゃがいも', amount: 4, unit: '個' }, { name: '塩昆布', amount: 2, unit: 'つまみ' }] }),
    )
    expect(result).toEqual({
      source: 'ai',
      ingredients: [
        { name: 'じゃがいも', amount: 4, unit: '個' },
        { name: '塩昆布', amount: 2, unit: 'つまみ' },
      ],
    })
  })

  test('LLM が失敗したら(無料枠切れなど)ルールのパーサーで分ける', async () => {
    const result = await readIngredientText('卵 2個\n塩 少々', async () => {
      throw new Error('4006: you have used up your daily free allocation of 10,000 neurons')
    })
    expect(result).toEqual({
      source: 'rules',
      ingredients: [
        { name: '卵', amount: 2, unit: '個' },
        { name: '塩', amount: null, unit: '少々' },
      ],
    })
  })

  test('読めない返事もルールのパーサーに戻す', async () => {
    const result = await readIngredientText('卵 2個', async () => 'すみません')
    expect(result.source).toBe('rules')
  })
})
