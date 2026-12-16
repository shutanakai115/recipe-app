import fc from 'fast-check'
import { describe, expect, test, vi } from 'vitest'
import {
  type DishDraft,
  type DraftState,
  EMPTY_DRAFT,
  type PageDraft,
  completeDraft,
  fillDraft,
  findRegistered,
  readInstagramPage,
  readLinkPage,
} from './dish-draft'
import { INGREDIENTS_MAX, INGREDIENT_NAME_MAX, type Ingredient } from './ingredients'
import { ReadLimitError } from './read-quota'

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
const POST = 'https://www.instagram.com/p/C1abc/'
const insta = (html: string) => readInstagramPage(html, POST)

const row = (name: string, amount: number | null, unit: string | null): Ingredient => ({ name, amount, unit })
const answer = (ingredients: unknown) => async () => JSON.stringify({ ingredients })
const pageDraft = (fields: Partial<PageDraft>): PageDraft => {
  const { ingredients: _ingredients, ...rest } = EMPTY_DRAFT
  return { ...rest, ingredientText: null, ...fields }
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
const recipeDraft: DishDraft = {
  name: '回鍋肉',
  referenceUrl: 'https://example.com/r/1',
  tagIds: ['t-main'],
  servings: 3,
  ingredients: [row('キャベツ', 0.25, '個')],
  memo: '炒める',
  imageUrl: 'https://img.example/a.jpg',
}

const MAKE = 'https://www.instagram.com/p/MAKE/'
const dishes = [
  { id: 'd1', name: '鶏むねのレモン蒸し', referenceUrl: MAKE },
  { id: 'd2', name: 'ねぎ塩だれ', referenceUrl: `${MAKE}?igsh=abc123` },
  { id: 'd3', name: '', referenceUrl: 'https://www.instagram.com/reel/ONLY/' },
  { id: 'd4', name: '鶏むねのレモン蒸し', referenceUrl: null },
  { id: 'd5', name: '鶏むねのレモン蒸し', referenceUrl: 'not a url' },
]

describe('振る舞い(B)', () => {
  test('B-001: インスタのキャプション(説明文の引用符の中)を作り方と材料の文の下書きにする', () => {
    expect(insta(instagramHtml)).toEqual({
      name: '【やみつき豚こま】',
      referenceUrl: POST,
      tagIds: [],
      servings: null,
      ingredientText: CAPTION,
      memo: CAPTION,
      imageUrl: 'https://scontent.cdninstagram.com/v/t51/a.jpg?stp=x&_nc_ht=y',
    })
    expect(insta(og({ 'og:description': ': &quot;  親子丼\n &quot;' }))?.memo).toBe('親子丼')
  })

  test('B-002: キャプションの1行目からハッシュタグを除いたものを料理名の候補にする', () => {
    expect(insta(instagramHtml)?.name).toBe('【やみつき豚こま】')
    expect(insta(og({ 'og:description': 'x: &quot;\n  \n #a 肉じゃが #b\n2行目&quot;' }))?.name).toBe('肉じゃが')
  })

  test('B-003: 料理名の候補は100文字まで。ハッシュタグしか無ければ候補にしない', () => {
    expect(insta(og({ 'og:description': `x: &quot;${'あ'.repeat(99)} い&quot;` }))?.name).toBe('あ'.repeat(99))
    expect(insta(og({ 'og:description': `x: &quot;#作り置き  ${'あ'.repeat(101)}&quot;` }))?.name).toBe('あ'.repeat(100))
    expect(insta(og({ 'og:description': 'x: &quot;#a #b&quot;' }))).toMatchObject({ name: null, memo: '#a #b' })
  })

  test('B-004: 説明文にキャプションが無ければ、タイトルの引用符の中を使う', () => {
    const html = og({ 'og:description': '12 likes', 'og:title': 'たろう on Instagram: &quot;親子丼&quot;' })
    expect(insta(html)).toMatchObject({ name: '親子丼', memo: '親子丼', ingredientText: '親子丼' })
  })

  test('B-005: og:image を写真の下書きにする(文字参照は戻す)。公開のアドレスでなければ使わない', () => {
    expect(insta(instagramHtml)?.imageUrl).toBe('https://scontent.cdninstagram.com/v/t51/a.jpg?stp=x&_nc_ht=y')
    expect(insta(og({ 'og:image': 'http://127.0.0.1/a.jpg', 'og:title': 'a: &quot;b&quot;' }))?.imageUrl).toBeNull()
  })

  test('B-006: キャプションも写真も読めないページ(ログイン画面)は何も入れない', () => {
    expect(insta('<html><head><title>Instagram</title></head></html>')).toBeNull()
    expect(insta(og({ 'og:title': 'Instagram', 'og:description': 'x: &quot;&quot;', 'og:image': ' ' }))).toBeNull()
    expect(insta(og({ 'og:description': 'x: &quot; \n &quot;' }))).toBeNull()
    expect(insta(og({ 'og:image': 'javascript:alert(1)' }))).toBeNull()
  })

  test('B-007: 引用符で囲まれていない説明文はキャプションとみなさない', () => {
    expect(insta(og({ 'og:description': 'a: &quot;b', 'og:image': 'https://i.example/a.jpg' }))).toMatchObject({
      name: null,
      memo: null,
      ingredientText: null,
    })
    expect(insta(og({ 'og:description': 'a &quot;b&quot;', 'og:image': 'https://i.example/a.jpg' }))?.memo).toBeNull()
  })

  test('B-008: og の property は名前が一致するものだけ読む。content の無いタグは飛ばす', () => {
    const html =
      '<meta property="og:image:width" content="640"><meta property="og:image"><META property="og:image" content="https://i.example/b.jpg">'
    expect(insta(html)?.imageUrl).toBe('https://i.example/b.jpg')
    expect(insta('<meta name="og:image" content="https://i.example/b.jpg">')).toBeNull()
  })

  test('B-009: Recipe のあるページは Recipe を読み、作り方は入れない', () => {
    const html = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Recipe', name: '回鍋肉' })}</script>${instagramHtml}`
    expect(readLinkPage(html, POST)).toMatchObject({ name: '回鍋肉', memo: null, ingredientText: null })
  })

  test('B-010: Recipe の無いページは、インスタの投稿・リールのときだけ og から読む', () => {
    expect(readLinkPage(instagramHtml, REEL)?.name).toBe('【やみつき豚こま】')
    expect(readLinkPage(instagramHtml, POST)?.name).toBe('【やみつき豚こま】')
    expect(readLinkPage(instagramHtml, 'https://www.instagram.com/someone/')).toBeNull()
    expect(readLinkPage(instagramHtml, 'https://www.sirogohan.com/recipe/x/')).toBeNull()
  })

  test('B-011: 下書きのリンクは、貼ったリンクから追跡用の値(igsh など)を消したもの', () => {
    expect(readLinkPage(instagramHtml, `${REEL}?igsh=abc123&utm_source=ig`)?.referenceUrl).toBe(REEL)
    expect(readInstagramPage(instagramHtml, 'not a url')?.referenceUrl).toBeNull()
  })

  test('B-012: 材料の文は LLM に読ませ、貼った文と合う行を材料の下書きにする', async () => {
    const text = '豚こま 200g\nしょうゆ・みりん 各大さじ2'
    const ask = vi.fn(answer([row('豚こま', 200, 'g'), row('しょうゆ', 2, '大さじ'), row('みりん', 2, '大さじ')]))
    expect(await completeDraft(pageDraft({ name: '豚こま炒め', ingredientText: text, servings: 2 }), ask)).toEqual({
      ...EMPTY_DRAFT,
      name: '豚こま炒め',
      servings: 2,
      ingredients: [row('豚こま', 200, 'g'), row('しょうゆ', 2, '大さじ'), row('みりん', 2, '大さじ')],
    })
    expect(ask).toHaveBeenCalledWith(text)
  })

  test('B-013: LLM が読めなかったとき(失敗・回数の上限・読めない返事)は、ルールのパーサーで1行ずつ分けて入れる', async () => {
    const text = '豚こま 200g\nしょうゆ 大さじ2'
    const expected = [row('豚こま', 200, 'g'), row('しょうゆ', 2, '大さじ')]
    const failing = [
      async () => {
        throw new Error('network')
      },
      async () => {
        throw new ReadLimitError('day')
      },
      async () => 'not json',
    ]
    for (const ask of failing) {
      expect((await completeDraft(pageDraft({ ingredientText: text }), ask)).ingredients).toEqual(expected)
    }
  })

  test('B-014: LLM を使わない呼び方では、材料の文をルールのパーサーで1行ずつ分ける', async () => {
    expect((await completeDraft(pageDraft({ ingredientText: '豚こま 200g\n塩 少々' }), null)).ingredients).toEqual([
      row('豚こま', 200, 'g'),
      { name: '塩', amount: null, unit: '少々' },
    ])
  })

  test('B-015: 材料の文が無ければ、LLM を呼ばず材料は空', async () => {
    const ask = vi.fn(answer([row('卵', 2, '個')]))
    expect(await completeDraft(pageDraft({ name: '親子丼', imageUrl: 'https://i.example/a.jpg' }), ask)).toEqual({
      ...EMPTY_DRAFT,
      name: '親子丼',
      imageUrl: 'https://i.example/a.jpg',
    })
    expect(ask).not.toHaveBeenCalled()
  })

  test('B-016: 材料は60行まで、材料名は50文字まで', async () => {
    const lines = Array.from({ length: INGREDIENTS_MAX + 5 }, (_, i) => `材料${i} ${i + 1}g`)
    const many = await completeDraft(pageDraft({ ingredientText: lines.join('\n') }), null)
    expect(many.ingredients).toHaveLength(INGREDIENTS_MAX)
    expect(many.ingredients.at(-1)).toEqual(row(`材料${INGREDIENTS_MAX - 1}`, INGREDIENTS_MAX, 'g'))
    const long = await completeDraft(pageDraft({ ingredientText: `${'あ'.repeat(INGREDIENT_NAME_MAX + 5)} 1個` }), null)
    expect(long.ingredients).toEqual([row('あ'.repeat(INGREDIENT_NAME_MAX), 1, '個')])
  })

  test('B-017: 空の欄にだけ入れる(リンク・料理名・作り方・品目・材料・写真)', () => {
    expect(fillDraft(empty, recipeDraft)).toEqual({
      referenceUrl: 'https://example.com/r/1',
      name: '回鍋肉',
      memo: '炒める',
      tagIds: ['t-main'],
      servings: 3,
      ingredients: recipeDraft.ingredients,
      imageUrl: 'https://img.example/a.jpg',
    })
    const written: DraftState = {
      referenceUrl: 'https://example.com/mine',
      name: '私の回鍋肉',
      memo: 'メモ',
      tagCount: 1,
      ingredientCount: 1,
      servingsTouched: false,
      hasPhoto: true,
    }
    expect(fillDraft(written, recipeDraft)).toEqual({})
  })

  test('B-018: 品目は、まだ1つも選んでいないときだけ入れる', () => {
    expect(fillDraft({ ...empty, tagCount: 1 }, recipeDraft)).not.toHaveProperty('tagIds')
    expect(fillDraft(empty, { ...recipeDraft, tagIds: [] })).not.toHaveProperty('tagIds')
    expect(fillDraft(empty, { ...recipeDraft, tagIds: ['a', 'b'] }).tagIds).toEqual(['a', 'b'])
  })

  test('B-019: 空白だけの欄は空とみなし、下書きの空白だけの値は入れない', () => {
    expect(fillDraft({ ...empty, referenceUrl: ' ', name: '  ', memo: '\n' }, recipeDraft)).toMatchObject({
      referenceUrl: 'https://example.com/r/1',
      name: '回鍋肉',
      memo: '炒める',
    })
    expect(fillDraft(empty, { ...recipeDraft, referenceUrl: ' https://example.com/r/1 ', name: ' 回鍋肉 ', memo: ' 炒める\n' })).toMatchObject({
      referenceUrl: 'https://example.com/r/1',
      name: '回鍋肉',
      memo: '炒める',
    })
    const blank = fillDraft(empty, { ...recipeDraft, referenceUrl: ' ', name: '  ', memo: ' \n' })
    expect(blank).not.toHaveProperty('referenceUrl')
    expect(blank).not.toHaveProperty('name')
    expect(blank).not.toHaveProperty('memo')
  })

  test('B-020: 何人分は、材料を入れるときだけ、まだ人数を触っていなければ合わせる', () => {
    expect(fillDraft({ ...empty, servingsTouched: true }, recipeDraft).servings).toBeUndefined()
    expect(fillDraft({ ...empty, ingredientCount: 2 }, recipeDraft).servings).toBeUndefined()
    expect(fillDraft(empty, { ...recipeDraft, ingredients: [] })).not.toHaveProperty('servings')
    expect(fillDraft(empty, { ...recipeDraft, servings: null })).not.toHaveProperty('servings')
  })

  test('B-021: 下書きに無い値は入れない(貼ったリンクの前の文は料理名だけ入る)', () => {
    expect(fillDraft(empty, EMPTY_DRAFT)).toEqual({})
    expect(fillDraft({ ...empty, referenceUrl: REEL }, { ...EMPTY_DRAFT, referenceUrl: REEL, name: '豚こま炒め' })).toEqual({
      name: '豚こま炒め',
    })
  })

  test('B-022: 同じリンクで同じ名前の料理は、もう登録してあるとみなす', () => {
    expect(findRegistered(dishes, MAKE, '鶏むねのレモン蒸し')).toEqual([{ id: 'd1', name: '鶏むねのレモン蒸し' }])
  })

  test('B-023: 1つの投稿から名前の違う料理を2つ登録してあれば、それぞれ自分の名前でだけ見つかる', () => {
    expect(findRegistered(dishes, MAKE, 'ねぎ塩だれ')).toEqual([{ id: 'd2', name: 'ねぎ塩だれ' }])
    expect(findRegistered(dishes, MAKE, '鶏むねの塩麹焼き')).toEqual([])
  })

  test('B-024: 料理名がまだ空なら、リンクだけで探す', () => {
    expect(findRegistered(dishes, MAKE, ' ').map((d) => d.id)).toEqual(['d1', 'd2'])
  })

  test('B-025: リンクだけで登録した料理(名前なし)は、リンクだけで見つかる', () => {
    expect(findRegistered(dishes, 'https://www.instagram.com/reel/ONLY/', 'ガパオ')).toEqual([{ id: 'd3', name: '' }])
  })

  test('B-026: 追跡用の値はどちらのリンクからも消してから比べる(前に保存した ?igsh= つきのリンクも見つかる)', () => {
    expect(findRegistered(dishes, `${MAKE}?utm_source=ig`, 'ねぎ塩だれ')).toEqual([{ id: 'd2', name: 'ねぎ塩だれ' }])
  })

  test('B-027: 名前は前後の空白を落とし、続いた空白を1つにしてから比べる', () => {
    expect(findRegistered(dishes, MAKE, ' 鶏むねの レモン蒸し ')).toEqual([])
    expect(
      findRegistered([{ id: 'x', name: '鶏むねの  レモン蒸し', referenceUrl: MAKE }], MAKE, ' 鶏むねの レモン蒸し\n'),
    ).toEqual([{ id: 'x', name: '鶏むねの  レモン蒸し' }])
  })

  test('B-028: リンクの無い料理・リンクの形でない欄では何も見つからない', () => {
    expect(findRegistered(dishes, 'MAKE', '鶏むねのレモン蒸し')).toEqual([])
    expect(findRegistered(dishes, '', '')).toEqual([])
    expect(findRegistered([{ id: 'x', name: 'a', referenceUrl: 'https://a.example/' }], 'https://b.example/', 'a')).toEqual([])
  })
})

const run = { seed: 20261216, numRuns: 500 }
const text = fc.oneof(fc.constant(''), fc.constant('  '), fc.string({ maxLength: 8 }))
const state = fc.record({
  referenceUrl: text,
  name: text,
  memo: text,
  tagCount: fc.nat({ max: 2 }),
  ingredientCount: fc.nat({ max: 3 }),
  servingsTouched: fc.boolean(),
  hasPhoto: fc.boolean(),
})
const draft: fc.Arbitrary<DishDraft> = fc.record({
  name: fc.option(fc.string({ minLength: 1, maxLength: 8 })),
  referenceUrl: fc.option(fc.constant('https://example.com/r/1')),
  tagIds: fc.array(fc.constantFrom('t1', 't2'), { maxLength: 2 }),
  servings: fc.option(fc.integer({ min: 1, max: 8 })),
  ingredients: fc.array(fc.record({ name: fc.string({ minLength: 1 }), amount: fc.constant(null), unit: fc.constant(null) }), {
    maxLength: 2,
  }),
  memo: fc.option(fc.string({ minLength: 1, maxLength: 8 })),
  imageUrl: fc.option(fc.constant('https://img.example/a.jpg')),
})
const links = ['https://www.instagram.com/p/A/', 'https://www.instagram.com/p/A/?igsh=x', 'https://www.instagram.com/p/B/', null]
const names = ['', '親子丼', ' 親子丼 ', 'カレー']
const registered = fc.array(
  fc.record({ id: fc.uuid(), name: fc.constantFrom(...names), referenceUrl: fc.constantFrom(...links) }),
  { maxLength: 6 },
)

describe('プロパティ(P)', () => {
  test('P-001: 利用者が書いた欄は、どの下書きを入れても書き換えない', () => {
    fc.assert(
      fc.property(state, draft, (s, d) => {
        const fill = fillDraft(s, d)
        if (s.referenceUrl.trim()) expect(fill.referenceUrl).toBeUndefined()
        if (s.name.trim()) expect(fill.name).toBeUndefined()
        if (s.memo.trim()) expect(fill.memo).toBeUndefined()
        if (s.tagCount > 0) expect(fill.tagIds).toBeUndefined()
        if (s.ingredientCount > 0) expect(fill.ingredients).toBeUndefined()
        if (s.servingsTouched) expect(fill.servings).toBeUndefined()
        if (s.hasPhoto) expect(fill.imageUrl).toBeUndefined()
      }),
      run,
    )
  })

  test('P-002: 入れたあとの下書きに同じ下書きをもう一度入れても、何も入らない', () => {
    fc.assert(
      fc.property(state, draft, (s, d) => {
        const fill = fillDraft(s, d)
        const next: DraftState = {
          referenceUrl: fill.referenceUrl ?? s.referenceUrl,
          name: fill.name ?? s.name,
          memo: fill.memo ?? s.memo,
          tagCount: fill.tagIds?.length ?? s.tagCount,
          ingredientCount: fill.ingredients?.length ?? s.ingredientCount,
          servingsTouched: s.servingsTouched,
          hasPhoto: s.hasPhoto || fill.imageUrl !== undefined,
        }
        expect(fillDraft(next, d)).toEqual({})
      }),
      run,
    )
  })

  test('P-003: 見つかる料理はどれも貼ったリンクと同じリンクで、料理名を空にすると見つかる料理は減らない', () => {
    fc.assert(
      fc.property(registered, fc.constantFrom(...links.slice(0, 3)), fc.constantFrom(...names), (list, link, name) => {
        const found = findRegistered(list, link!, name)
        const byLink = findRegistered(list, link!, '')
        for (const dish of found) expect(byLink).toContainEqual(dish)
        const clean = (url: string | null) => url?.replace('?igsh=x', '')
        for (const dish of byLink) expect(clean(list.find((d) => d.id === dish.id)!.referenceUrl)).toBe(clean(link))
      }),
      run,
    )
  })
})
