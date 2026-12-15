import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { type DraftState, type PageDraft, fillDraft, readInstagramPage, readLinkPage } from './link-draft'

const og = (tags: Record<string, string>) =>
  `<html><head>${Object.entries(tags)
    .map(([p, c]) => `<meta property="${p}" content="${c}" />`)
    .join('')}</head><body></body></html>`

const CAPTION = '【やみつき豚こま】#簡単レシピ\n材料(2人分)\n豚こま 200g'
const instagramHtml = og({
  'og:title': 'たろう on Instagram: &quot;ignored&quot;',
  'og:description': `1,234 likes, 5 comments - cook.taro_1 on December 1, 2026: &quot;${CAPTION.replace('\n', '&#10;').replace('\n', '&#10;')}&quot;. `,
  'og:image': 'https://scontent.cdninstagram.com/v/t51/a.jpg?stp=x&amp;_nc_ht=y',
})
const REEL = 'https://www.instagram.com/reel/C1abc/'

const empty: DraftState = { name: '', method: '', ingredientCount: 0, servingsTouched: false, hasPhoto: false }
const recipePage: PageDraft = {
  name: '回鍋肉',
  servings: 3,
  ingredients: [{ name: 'キャベツ', amount: 0.25, unit: '個' }],
  imageUrl: 'https://img.example/a.jpg',
  method: null,
}

describe('振る舞い(B)', () => {
  test('B-001: インスタのキャプション(説明文の引用符の中)を作り方の下書きにする', () => {
    expect(readInstagramPage(instagramHtml)).toEqual({
      name: '【やみつき豚こま】',
      servings: null,
      ingredients: [],
      imageUrl: 'https://scontent.cdninstagram.com/v/t51/a.jpg?stp=x&_nc_ht=y',
      method: CAPTION,
    })
    expect(readInstagramPage(og({ 'og:description': ': &quot;  親子丼\n &quot;' }))?.method).toBe('親子丼')
  })

  test('B-002: キャプションの1行目からハッシュタグを除いたものを料理名の候補にする', () => {
    expect(readInstagramPage(instagramHtml)?.name).toBe('【やみつき豚こま】')
    expect(readInstagramPage(og({ 'og:description': 'x: &quot;\n  \n #a 肉じゃが #b\n2行目&quot;' }))?.name).toBe('肉じゃが')
  })

  test('B-003: 料理名の候補は100文字まで。ハッシュタグしか無ければ候補にしない', () => {
    expect(readInstagramPage(og({ 'og:description': `x: &quot;${'あ'.repeat(99)} い&quot;` }))?.name).toBe('あ'.repeat(99))
    expect(readInstagramPage(og({ 'og:description': `x: &quot;#作り置き  ${'あ'.repeat(101)}&quot;` }))?.name).toBe('あ'.repeat(100))
    expect(readInstagramPage(og({ 'og:description': 'x: &quot;#a #b&quot;' }))).toMatchObject({ name: null, method: '#a #b' })
  })

  test('B-004: 説明文にキャプションが無ければ、タイトルの引用符の中を使う', () => {
    const html = og({ 'og:description': '12 likes', 'og:title': 'たろう on Instagram: &quot;親子丼&quot;' })
    expect(readInstagramPage(html)).toMatchObject({ name: '親子丼', method: '親子丼' })
  })

  test('B-005: og:image を写真の下書きにする(文字参照は戻す)。公開のアドレスでなければ使わない', () => {
    expect(readInstagramPage(instagramHtml)?.imageUrl).toBe('https://scontent.cdninstagram.com/v/t51/a.jpg?stp=x&_nc_ht=y')
    expect(readInstagramPage(og({ 'og:image': 'http://127.0.0.1/a.jpg', 'og:title': 'a: &quot;b&quot;' }))?.imageUrl).toBeNull()
  })

  test('B-006: キャプションも写真も読めないページ(ログイン画面)は何も入れない', () => {
    expect(readInstagramPage('<html><head><title>Instagram</title></head></html>')).toBeNull()
    expect(readInstagramPage(og({ 'og:title': 'Instagram', 'og:description': 'x: &quot;&quot;', 'og:image': ' ' }))).toBeNull()
    expect(readInstagramPage(og({ 'og:description': 'x: &quot; \n &quot;' }))).toBeNull()
    expect(readInstagramPage(og({ 'og:image': 'javascript:alert(1)' }))).toBeNull()
  })

  test('B-007: 引用符で囲まれていない説明文はキャプションとみなさない', () => {
    expect(readInstagramPage(og({ 'og:description': 'a: &quot;b', 'og:image': 'https://i.example/a.jpg' }))).toMatchObject({
      name: null,
      method: null,
    })
    expect(readInstagramPage(og({ 'og:description': 'a &quot;b&quot;', 'og:image': 'https://i.example/a.jpg' }))?.method).toBeNull()
  })

  test('B-008: og の property は名前が一致するものだけ読む。content の無いタグは飛ばす', () => {
    const html =
      '<meta property="og:image:width" content="640"><meta property="og:image"><META property="og:image" content="https://i.example/b.jpg">'
    expect(readInstagramPage(html)?.imageUrl).toBe('https://i.example/b.jpg')
    expect(readInstagramPage('<meta name="og:image" content="https://i.example/b.jpg">')).toBeNull()
  })

  test('B-009: Recipe のあるページは Recipe を読み、作り方は入れない', () => {
    const html = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Recipe', name: '回鍋肉' })}</script>`
    expect(readLinkPage(html, 'https://www.instagram.com/p/x/')).toMatchObject({ name: '回鍋肉', method: null })
  })

  test('B-010: Recipe の無いページは、インスタの投稿・リールのときだけ og から読む', () => {
    expect(readLinkPage(instagramHtml, REEL)?.name).toBe('【やみつき豚こま】')
    expect(readLinkPage(instagramHtml, 'https://www.instagram.com/p/C1abc/')?.name).toBe('【やみつき豚こま】')
    expect(readLinkPage(instagramHtml, 'https://www.instagram.com/someone/')).toBeNull()
    expect(readLinkPage(instagramHtml, 'https://www.sirogohan.com/recipe/x/')).toBeNull()
  })

  test('B-011: 空の欄にだけ入れる(料理名・作り方・材料・写真)', () => {
    expect(fillDraft(empty, { ...recipePage, method: '炒める' })).toEqual({
      name: '回鍋肉',
      method: '炒める',
      servings: 3,
      ingredients: recipePage.ingredients,
      imageUrl: 'https://img.example/a.jpg',
    })
    expect(
      fillDraft({ name: '私の回鍋肉', method: 'メモ', ingredientCount: 1, servingsTouched: false, hasPhoto: true }, {
        ...recipePage,
        method: '炒める',
      }),
    ).toEqual({})
  })

  test('B-012: 空白だけの欄は空とみなし、ページの空白だけの値は入れない', () => {
    expect(fillDraft({ ...empty, name: '  ', method: '\n' }, { ...recipePage, method: '炒める' })).toMatchObject({
      name: '回鍋肉',
      method: '炒める',
    })
    expect(fillDraft(empty, { ...recipePage, name: ' 回鍋肉 ', method: ' \n' })).toMatchObject({ name: '回鍋肉' })
    expect(fillDraft(empty, { ...recipePage, name: '  ', method: ' \n' })).not.toHaveProperty('method')
    expect(fillDraft(empty, { ...recipePage, name: '  ', method: ' \n' })).not.toHaveProperty('name')
  })

  test('B-013: 何人分は、材料を入れるときだけ、まだ人数を触っていなければ合わせる', () => {
    expect(fillDraft({ ...empty, servingsTouched: true }, recipePage).servings).toBeUndefined()
    expect(fillDraft({ ...empty, ingredientCount: 2 }, recipePage).servings).toBeUndefined()
    expect(fillDraft(empty, { ...recipePage, ingredients: [] })).not.toHaveProperty('servings')
    expect(fillDraft(empty, { ...recipePage, servings: null })).not.toHaveProperty('servings')
  })

  test('B-014: ページから読めなかった値は入れない', () => {
    expect(fillDraft(empty, { name: null, servings: null, ingredients: [], imageUrl: null, method: null })).toEqual({})
  })
})

const run = { seed: 20261216, numRuns: 500 }
const text = fc.oneof(fc.constant(''), fc.constant('  '), fc.string({ maxLength: 8 }))
const state = fc.record({
  name: text,
  method: text,
  ingredientCount: fc.nat({ max: 3 }),
  servingsTouched: fc.boolean(),
  hasPhoto: fc.boolean(),
})
const page = fc.record({
  name: fc.option(fc.string({ minLength: 1, maxLength: 8 })),
  servings: fc.option(fc.integer({ min: 1, max: 8 })),
  ingredients: fc.array(fc.record({ name: fc.string({ minLength: 1 }), amount: fc.constant(null), unit: fc.constant(null) }), {
    maxLength: 2,
  }),
  imageUrl: fc.option(fc.constant('https://img.example/a.jpg')),
  method: fc.option(fc.string({ minLength: 1, maxLength: 8 })),
})

describe('プロパティ(P)', () => {
  test('P-001: 利用者が書いた欄は、どのページを読んでも書き換えない', () => {
    fc.assert(
      fc.property(state, page, (s, p) => {
        const fill = fillDraft(s, p)
        if (s.name.trim()) expect(fill.name).toBeUndefined()
        if (s.method.trim()) expect(fill.method).toBeUndefined()
        if (s.ingredientCount > 0) expect(fill.ingredients).toBeUndefined()
        if (s.servingsTouched) expect(fill.servings).toBeUndefined()
        if (s.hasPhoto) expect(fill.imageUrl).toBeUndefined()
      }),
      run,
    )
  })

  test('P-002: 入れたあとの下書きに同じページをもう一度読んでも、何も入らない', () => {
    fc.assert(
      fc.property(state, page, (s, p) => {
        const fill = fillDraft(s, p)
        const next: DraftState = {
          name: fill.name ?? s.name,
          method: fill.method ?? s.method,
          ingredientCount: fill.ingredients?.length ?? s.ingredientCount,
          servingsTouched: s.servingsTouched,
          hasPhoto: s.hasPhoto || fill.imageUrl !== undefined,
        }
        expect(fillDraft(next, p)).toEqual({})
      }),
      run,
    )
  })
})
