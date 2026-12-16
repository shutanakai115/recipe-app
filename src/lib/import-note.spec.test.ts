import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { type DishDraft, type DraftState, EMPTY_DRAFT } from './dish-draft'
import { importNote } from './import-note'

const PREMIUM: DishDraft = {
  ...EMPTY_DRAFT,
  name: 'レンジで簡単！プロ級白だしカルボナーラ',
  referenceUrl: 'https://cookpad.com/jp/recipes/25653415',
  imageUrl: 'https://og-image.cookpad.com/global/jp/recipe/25653415?t=1795233187',
  missingReason: 'cookpad-without-recipe',
}
const RECIPE: DishDraft = {
  ...EMPTY_DRAFT,
  name: '肉じゃが',
  referenceUrl: 'https://cookpad.com/jp/recipes/22453438',
  tagIds: ['t-main'],
  servings: 2,
  ingredients: [{ name: '豚バラ肉', amount: 200, unit: 'g' }],
  memo: '1. 切る',
  imageUrl: 'https://og-image.cookpad.com/global/jp/recipe/22453438?t=1796480621',
}
const NO_INGREDIENTS: DishDraft = {
  ...EMPTY_DRAFT,
  name: 'れんこんのきんぴら',
  referenceUrl: 'https://www.sirogohan.com/recipe/renkon/',
  memo: '1. 切る\n2. 炒める',
  imageUrl: 'https://www.sirogohan.com/img/renkon.jpg',
}

const empty: DraftState = {
  referenceUrl: '',
  name: '',
  memo: '',
  tagCount: 0,
  ingredientCount: 0,
  servingsTouched: false,
  hasPhoto: false,
}
const full: DraftState = {
  referenceUrl: 'https://example.com/mine',
  name: '回鍋肉',
  memo: '炒める',
  tagCount: 1,
  ingredientCount: 2,
  servingsTouched: true,
  hasPhoto: true,
}
const SAID_PREMIUM = 'クックパッドのプレミアムのレシピなら、材料と作り方は会員にしか見えません'
const NOTHING_READ = 'このリンクからは料理名や写真を読めませんでした。リンクだけでも登録できます'

describe('振る舞い(B)', () => {
  test('B-001: クックパッドの Recipe の無いページを空の欄に貼ると、入れた欄・読めなかった欄と、プレミアムなら会員にしか見えないことを言う', () => {
    expect(importNote(PREMIUM, empty, true)).toEqual({
      text: `リンクから料理名・写真を入れました。材料・作り方はこのページから読めませんでした。${SAID_PREMIUM}`,
      filled: true,
    })
  })

  test('B-002: 全部読めたページは、入れた欄だけを言う。並びは画面の欄の順(料理名・写真・品目・何人分・材料・作り方)', () => {
    expect(importNote(RECIPE, empty, true)).toEqual({
      text: 'リンクから料理名・写真・品目・何人分・材料・作り方を入れました',
      filled: true,
    })
  })

  test('B-003: 利用者が先に書いた欄は、入れた欄にも読めなかった欄にも出さない', () => {
    expect(importNote(PREMIUM, { ...empty, name: 'わたしのカルボナーラ' }, true)?.text).toBe(
      `リンクから写真を入れました。材料・作り方はこのページから読めませんでした。${SAID_PREMIUM}`,
    )
    expect(importNote({ ...RECIPE, name: null }, { ...full, name: ' ' }, true)).toEqual({
      text: '料理名はこのページから読めませんでした',
      filled: false,
    })
  })

  test('B-004: 材料の無いページは、材料が読めなかったと言い、クックパッドの話はしない', () => {
    expect(importNote(NO_INGREDIENTS, empty, true)).toEqual({
      text: 'リンクから料理名・写真・作り方を入れました。材料はこのページから読めませんでした',
      filled: true,
    })
  })

  test('B-005: ページに写真のアドレスがあって取れなかったときは、写真をどちらの文にも出さない。アドレスが無ければ読めなかった欄に出す', () => {
    expect(importNote(NO_INGREDIENTS, empty, false)?.text).toBe('リンクから料理名・作り方を入れました。材料はこのページから読めませんでした')
    expect(importNote({ ...NO_INGREDIENTS, imageUrl: null }, { ...empty, ingredientCount: 1 }, true)?.text).toBe(
      'リンクから料理名・作り方を入れました。写真はこのページから読めませんでした',
    )
    expect(importNote(NO_INGREDIENTS, { ...full, hasPhoto: true }, true)).toBeNull()
  })

  test('B-006: 空白だけの料理名・作り方は、空の欄とみなす', () => {
    expect(importNote({ ...RECIPE, name: null, memo: ' ' }, { ...full, name: '  ', memo: '\n' }, false)?.text).toBe(
      '料理名・作り方はこのページから読めませんでした',
    )
  })

  test('B-007: クックパッドの理由は、材料か作り方が空のままのときだけ言う', () => {
    expect(importNote(PREMIUM, { ...full, memo: '' }, false)?.text).toBe(`作り方はこのページから読めませんでした。${SAID_PREMIUM}`)
    expect(importNote(PREMIUM, { ...full, ingredientCount: 0 }, false)?.text).toBe(
      `材料はこのページから読めませんでした。${SAID_PREMIUM}`,
    )
    expect(importNote({ ...PREMIUM, imageUrl: null }, { ...full, name: '' }, false)?.text).toBe('リンクから料理名を入れました')
    expect(importNote({ ...PREMIUM, imageUrl: null }, { ...full, hasPhoto: false }, false)?.text).toBe(
      '写真はこのページから読めませんでした',
    )
  })

  test('B-008: ページから何も読めなかったリンクは、リンクだけでも登録できると言う', () => {
    expect(importNote(null, empty, false)).toEqual({ text: NOTHING_READ, filled: false })
    expect(importNote(null, full, false)?.text).toBe(NOTHING_READ)
  })

  test('B-009: 欄がもう全部埋まっていて何も入れなかったときは、何も言わない', () => {
    expect(importNote(PREMIUM, full, true)).toBeNull()
    expect(importNote(RECIPE, full, true)).toBeNull()
  })
})

const run = { seed: 20261216, numRuns: 500 }
const text = fc.constantFrom('', '  ', 'あ')
const before = fc.record({
  referenceUrl: text,
  name: text,
  memo: text,
  tagCount: fc.nat({ max: 1 }),
  ingredientCount: fc.nat({ max: 1 }),
  servingsTouched: fc.boolean(),
  hasPhoto: fc.boolean(),
})
const draft: fc.Arbitrary<DishDraft> = fc.record({
  name: fc.constantFrom(null, ' ', '親子丼'),
  referenceUrl: fc.constant(null),
  tagIds: fc.constantFrom([], ['t1']),
  servings: fc.constantFrom(null, 2),
  ingredients: fc.constantFrom([], [{ name: '卵', amount: 2, unit: '個' }]),
  memo: fc.constantFrom(null, '\n', '煮る'),
  imageUrl: fc.constantFrom(null, 'https://img.example/a.jpg'),
  missingReason: fc.constantFrom(null, 'cookpad-without-recipe' as const),
})

const listed = (note: string, ending: string) =>
  note
    .split('。')
    .find((sentence) => sentence.endsWith(ending))
    ?.replace(/^リンクから/, '')
    .replace(ending, '')
    .split('・') ?? []
const said = (note: string) => [...listed(note, 'を入れました'), ...listed(note, 'はこのページから読めませんでした')]

describe('プロパティ(P)', () => {
  test('P-001: 先に書いてあった欄は、どの下書きでも、入れた欄にも読めなかった欄にも出ない', () => {
    fc.assert(
      fc.property(before, draft, fc.boolean(), (state, d, fetched) => {
        const parts = said(importNote(d, state, fetched)?.text ?? '')
        if (state.name.trim()) expect(parts).not.toContain('料理名')
        if (state.memo.trim()) expect(parts).not.toContain('作り方')
        if (state.ingredientCount > 0) expect(parts).not.toContain('材料')
        if (state.hasPhoto) expect(parts).not.toContain('写真')
        if (state.tagCount > 0) expect(parts).not.toContain('品目')
      }),
      run,
    )
  })

  test('P-002: 1つの欄が、入れた欄と読めなかった欄の両方に出ることはない', () => {
    fc.assert(
      fc.property(before, draft, fc.boolean(), (state, d, fetched) => {
        const note = importNote(d, state, fetched)?.text ?? ''
        const missing = listed(note, 'はこのページから読めませんでした')
        for (const label of listed(note, 'を入れました')) expect(missing).not.toContain(label)
      }),
      run,
    )
  })
})
