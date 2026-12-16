import { readFileSync } from 'node:fs'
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
  photoCrop,
  readInstagramPage,
  readLinkPage,
} from './dish-draft'
import { INGREDIENT_TEXT_MAX } from './ingredient-reading'
import { INGREDIENTS_MAX, INGREDIENT_NAME_MAX, type Ingredient } from './ingredients'
import { ReadLimitError } from './read-quota'
import { readRecipePage } from './recipe-import'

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

const COOKPAD = 'https://cookpad.com/jp/recipes/25653415'
const COOKPAD_CARD = 'https://og-image.cookpad.com/global/jp/recipe/25653415?t=1795233187'
const PREMIUM_NAME = 'レンジで簡単！プロ級白だしカルボナーラ'
const premiumHtml = og({
  'og:title': `${PREMIUM_NAME} by アイミ｜ラクうま幸せごはん`,
  'og:description': `「${PREMIUM_NAME}」の作り方。レンジだけで簡単に作れる絶品カルボナーラです。`,
  'og:image': COOKPAD_CARD,
  'og:url': COOKPAD,
})

const row = (name: string, amount: number | null, unit: string | null): Ingredient => ({ name, amount, unit })
const answer = (ingredients: unknown) => async () => JSON.stringify({ ingredients })
const pageDraft = (fields: Partial<PageDraft>): PageDraft => {
  const { ingredients: _ingredients, ...rest } = EMPTY_DRAFT
  return { ...rest, ingredientSource: null, ...fields }
}
const caption = (text: string) => pageDraft({ ingredientSource: { from: 'caption', text }, memo: text })
const lines = (text: string) => pageDraft({ ingredientSource: { from: 'lines', text } })
const neverAsked = () =>
  vi.fn(async (): Promise<unknown> => {
    throw new Error('the model must not be asked')
  })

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
  missingReason: null,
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
      ingredientSource: { from: 'caption', text: CAPTION },
      memo: CAPTION,
      imageUrl: 'https://scontent.cdninstagram.com/v/t51/a.jpg?stp=x&_nc_ht=y',
      missingReason: null,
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
    expect(insta(html)).toMatchObject({ name: '親子丼', memo: '親子丼', ingredientSource: { from: 'caption', text: '親子丼' } })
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
      ingredientSource: null,
    })
    expect(insta(og({ 'og:description': 'a &quot;b&quot;', 'og:image': 'https://i.example/a.jpg' }))?.memo).toBeNull()
  })

  test('B-008: og の property は名前が一致するものだけ読む。content の無いタグは飛ばす', () => {
    const html =
      '<meta property="og:image:width" content="640"><meta property="og:image"><META property="og:image" content="https://i.example/b.jpg">'
    expect(insta(html)?.imageUrl).toBe('https://i.example/b.jpg')
    expect(insta('<meta name="og:image" content="https://i.example/b.jpg">')).toBeNull()
  })

  test('B-009: Recipe のあるページは Recipe を読む。作り方は Recipe の手順から入れ、手順が無ければキャプションでも埋めない', () => {
    const withRecipe = (fields: Record<string, unknown>) =>
      `<script type="application/ld+json">${JSON.stringify({ '@type': 'Recipe', name: '回鍋肉', ...fields })}</script>${instagramHtml}`
    expect(readLinkPage(withRecipe({ recipeInstructions: ['キャベツを切る', '炒める'] }), POST)).toMatchObject({
      name: '回鍋肉',
      memo: '1. キャベツを切る\n2. 炒める',
      ingredientSource: null,
    })
    expect(readLinkPage(withRecipe({}), POST)).toMatchObject({ name: '回鍋肉', memo: null, ingredientSource: null })
  })

  test('B-010: Recipe の無いページは、インスタの投稿・リールと、クックパッドのレシピ(/jp/recipes/番号)のときだけ og から読む', () => {
    expect(readLinkPage(instagramHtml, REEL)?.name).toBe('【やみつき豚こま】')
    expect(readLinkPage(instagramHtml, POST)?.name).toBe('【やみつき豚こま】')
    expect(readLinkPage(instagramHtml, 'https://www.instagram.com/someone/')).toBeNull()
    expect(readLinkPage(instagramHtml, 'https://www.sirogohan.com/recipe/x/')).toBeNull()
    expect(readLinkPage(premiumHtml, COOKPAD)?.name).toBe(PREMIUM_NAME)
    expect(readLinkPage(premiumHtml, 'https://cookpad.com/jp/recipes/25653415-renji')?.name).toBe(PREMIUM_NAME)
    expect(readLinkPage(premiumHtml, 'https://cookpad.com/jp/rl/%E8%82%89')).toBeNull()
    expect(readLinkPage(premiumHtml, 'https://cookpad.com/jp/recipes/new')).toBeNull()
    expect(readLinkPage(premiumHtml, 'https://cookpad.com/uk/jp/recipes/1')).toBeNull()
    expect(readLinkPage(premiumHtml, 'https://example.com/jp/recipes/25653415')).toBeNull()
  })

  test('B-011: 下書きのリンクは、貼ったリンクから追跡用の値(igsh など)を消したもの', () => {
    expect(readLinkPage(instagramHtml, `${REEL}?igsh=abc123&utm_source=ig`)?.referenceUrl).toBe(REEL)
    expect(readInstagramPage(instagramHtml, 'not a url')?.referenceUrl).toBeNull()
  })

  test('B-012: キャプションの材料は LLM に読ませ、キャプションと合う行を材料の下書きにする', async () => {
    const text = '豚こま 200g\nしょうゆ・みりん 各大さじ2'
    const ask = vi.fn(answer([row('豚こま', 200, 'g'), row('しょうゆ', 2, '大さじ'), row('みりん', 2, '大さじ')]))
    expect(await completeDraft({ ...caption(text), name: '豚こま炒め', servings: 2 }, ask)).toEqual({
      ...EMPTY_DRAFT,
      name: '豚こま炒め',
      servings: 2,
      memo: text,
      ingredients: [row('豚こま', 200, 'g'), row('しょうゆ', 2, '大さじ'), row('みりん', 2, '大さじ')],
    })
    expect(ask).toHaveBeenCalledWith(text)
  })

  test('B-013: キャプションを LLM が読めなかったとき(失敗・回数の上限・読めない返事・キャプションに無い材料だけの返事)は、材料を空にし、キャプションは作り方に残す', async () => {
    const page = insta(instagramHtml)!
    const failing = [
      async () => {
        throw new Error('network')
      },
      async () => {
        throw new ReadLimitError('day')
      },
      async () => {
        throw new ReadLimitError('minute')
      },
      async () => 'not json',
      answer([row('牛肉', 300, 'g')]),
    ]
    for (const ask of failing) {
      expect(await completeDraft(page, ask)).toMatchObject({ name: '【やみつき豚こま】', memo: CAPTION, ingredients: [] })
    }
  })

  test('B-014: LLM を使わない呼び方では、キャプションから材料を入れない(作り方には残す)', async () => {
    expect(await completeDraft(insta(instagramHtml)!, null)).toMatchObject({ memo: CAPTION, ingredients: [] })
  })

  test('B-015: 4000文字を超えるキャプションは LLM に読ませず、材料は空', async () => {
    const ask = vi.fn(answer([row('卵', 2, '個')]))
    const over = `卵 2個\n${'あ'.repeat(INGREDIENT_TEXT_MAX - 4)}`
    expect((await completeDraft(caption(over), ask)).ingredients).toEqual([])
    expect(ask).not.toHaveBeenCalled()
    expect((await completeDraft(caption(over.slice(0, INGREDIENT_TEXT_MAX)), ask)).ingredients).toEqual([row('卵', 2, '個')])
    expect(ask).toHaveBeenCalledOnce()
  })

  test('B-016: レシピのページの材料(1行に1つ)は LLM を呼ばず、ルールのパーサーで1行ずつ分ける', async () => {
    const url = 'https://www.kurashiru.com/recipes/82b3201b-29f4-4db9-9fbb-82a1ce16d247'
    const html = readFileSync(new URL('./fixtures/kurashiru-nikujaga.html', import.meta.url), 'utf8')
    const ask = neverAsked()
    const draft = await completeDraft(readRecipePage(html, url)!, ask)
    expect(draft.ingredients).toHaveLength(11)
    expect(draft.ingredients.slice(0, 2)).toEqual([row('豚こま切れ肉', 200, 'g'), row('じゃがいも', 3, '個')])
    expect(draft.ingredients.at(-1)).toEqual({ name: 'サラダ油', amount: null, unit: '適量' })
    expect(ask).not.toHaveBeenCalled()
    expect((await completeDraft(lines('豚こま 200g\n塩 少々'), null)).ingredients).toEqual([
      row('豚こま', 200, 'g'),
      { name: '塩', amount: null, unit: '少々' },
    ])
  })

  test('B-017: 材料の文が無ければ、LLM を呼ばず材料は空', async () => {
    const ask = neverAsked()
    expect(await completeDraft(pageDraft({ name: '親子丼', imageUrl: 'https://i.example/a.jpg' }), ask)).toEqual({
      ...EMPTY_DRAFT,
      name: '親子丼',
      imageUrl: 'https://i.example/a.jpg',
    })
    expect(ask).not.toHaveBeenCalled()
  })

  test('B-018: 材料は60行まで、材料名は50文字まで', async () => {
    const many = Array.from({ length: INGREDIENTS_MAX + 5 }, (_, i) => `材料${i} ${i + 1}g`)
    const fromLines = await completeDraft(lines(many.join('\n')), null)
    expect(fromLines.ingredients).toHaveLength(INGREDIENTS_MAX)
    expect(fromLines.ingredients.at(-1)).toEqual(row(`材料${INGREDIENTS_MAX - 1}`, INGREDIENTS_MAX, 'g'))
    const long = await completeDraft(lines(`${'あ'.repeat(INGREDIENT_NAME_MAX + 5)} 1個`), null)
    expect(long.ingredients).toEqual([row('あ'.repeat(INGREDIENT_NAME_MAX), 1, '個')])
  })

  test('B-019: 空の欄にだけ入れる(リンク・料理名・作り方・品目・材料・写真)', () => {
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

  test('B-020: 品目は、まだ1つも選んでいないときだけ入れる', () => {
    expect(fillDraft({ ...empty, tagCount: 1 }, recipeDraft)).not.toHaveProperty('tagIds')
    expect(fillDraft(empty, { ...recipeDraft, tagIds: [] })).not.toHaveProperty('tagIds')
    expect(fillDraft(empty, { ...recipeDraft, tagIds: ['a', 'b'] }).tagIds).toEqual(['a', 'b'])
  })

  test('B-021: 空白だけの欄は空とみなし、下書きの空白だけの値は入れない', () => {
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

  test('B-022: 何人分は、材料を入れるときだけ、まだ人数を触っていなければ合わせる', () => {
    expect(fillDraft({ ...empty, servingsTouched: true }, recipeDraft).servings).toBeUndefined()
    expect(fillDraft({ ...empty, ingredientCount: 2 }, recipeDraft).servings).toBeUndefined()
    expect(fillDraft(empty, { ...recipeDraft, ingredients: [] })).not.toHaveProperty('servings')
    expect(fillDraft(empty, { ...recipeDraft, servings: null })).not.toHaveProperty('servings')
  })

  test('B-023: 下書きに無い値は入れない(貼ったリンクの前の文は料理名だけ入る)', () => {
    expect(fillDraft(empty, EMPTY_DRAFT)).toEqual({})
    expect(fillDraft({ ...empty, referenceUrl: REEL }, { ...EMPTY_DRAFT, referenceUrl: REEL, name: '豚こま炒め' })).toEqual({
      name: '豚こま炒め',
    })
  })

  test('B-024: 同じリンクで同じ名前の料理は、もう登録してあるとみなす', () => {
    expect(findRegistered(dishes, MAKE, '鶏むねのレモン蒸し')).toEqual([{ id: 'd1', name: '鶏むねのレモン蒸し' }])
  })

  test('B-025: 1つの投稿から名前の違う料理を2つ登録してあれば、それぞれ自分の名前でだけ見つかる', () => {
    expect(findRegistered(dishes, MAKE, 'ねぎ塩だれ')).toEqual([{ id: 'd2', name: 'ねぎ塩だれ' }])
    expect(findRegistered(dishes, MAKE, '鶏むねの塩麹焼き')).toEqual([])
  })

  test('B-026: 料理名がまだ空なら、リンクだけで探す', () => {
    expect(findRegistered(dishes, MAKE, ' ').map((d) => d.id)).toEqual(['d1', 'd2'])
  })

  test('B-027: リンクだけで登録した料理(名前なし)は、リンクだけで見つかる', () => {
    expect(findRegistered(dishes, 'https://www.instagram.com/reel/ONLY/', 'ガパオ')).toEqual([{ id: 'd3', name: '' }])
  })

  test('B-028: 追跡用の値はどちらのリンクからも消してから比べる(前に保存した ?igsh= つきのリンクも見つかる)', () => {
    expect(findRegistered(dishes, `${MAKE}?utm_source=ig`, 'ねぎ塩だれ')).toEqual([{ id: 'd2', name: 'ねぎ塩だれ' }])
  })

  test('B-029: 名前は前後の空白を落とし、続いた空白を1つにしてから比べる', () => {
    expect(findRegistered(dishes, MAKE, ' 鶏むねの レモン蒸し ')).toEqual([])
    expect(
      findRegistered([{ id: 'x', name: '鶏むねの  レモン蒸し', referenceUrl: MAKE }], MAKE, ' 鶏むねの レモン蒸し\n'),
    ).toEqual([{ id: 'x', name: '鶏むねの  レモン蒸し' }])
  })

  test('B-030: リンクの無い料理・リンクの形でない欄では何も見つからない', () => {
    expect(findRegistered(dishes, 'MAKE', '鶏むねのレモン蒸し')).toEqual([])
    expect(findRegistered(dishes, '', '')).toEqual([])
    expect(findRegistered([{ id: 'x', name: 'a', referenceUrl: 'https://a.example/' }], 'https://b.example/', 'a')).toEqual([])
  })

  test('B-031: クックパッドの共有カード(横長)は、料理の写真がある左の正方形だけを使う', () => {
    const card = 'https://og-image.cookpad.com/global/jp/recipe/22453438?t=1796480621'
    expect(photoCrop(card, 1200, 628)).toEqual({ x: 31, y: 31, size: 566 })
    expect(photoCrop(card, 943, 628)).toEqual({ x: 31, y: 31, size: 566 })
  })

  test('B-032: クックパッドの画像でも横長でなければ(カードの作りが変わったら)切らない', () => {
    expect(photoCrop('https://og-image.cookpad.com/x', 942, 628)).toBeNull()
    expect(photoCrop('https://og-image.cookpad.com/x', 628, 628)).toBeNull()
  })

  test('B-033: ほかのサイトの画像・アドレスでない文字は切らない', () => {
    expect(photoCrop('https://video.kurashiru.com/a.jpg', 1200, 628)).toBeNull()
    expect(photoCrop('https://img.og-image.cookpad.com/x', 1200, 628)).toBeNull()
    expect(photoCrop('og-image.cookpad.com', 1200, 628)).toBeNull()
  })

  test('B-034: クックパッドのレシピで Recipe の無いページ(プレミアム限定など)は、og のタイトルと画像から料理名と写真だけ読み、材料と作り方は空のまま理由を付ける', async () => {
    const page = readLinkPage(premiumHtml, `${COOKPAD}?utm_source=share`)
    expect(page).toEqual({
      name: PREMIUM_NAME,
      referenceUrl: COOKPAD,
      tagIds: [],
      servings: null,
      ingredientSource: null,
      memo: null,
      imageUrl: COOKPAD_CARD,
      missingReason: 'cookpad-without-recipe',
    })
    expect(await completeDraft(page!, neverAsked())).toEqual({
      ...EMPTY_DRAFT,
      name: PREMIUM_NAME,
      referenceUrl: COOKPAD,
      imageUrl: COOKPAD_CARD,
      missingReason: 'cookpad-without-recipe',
    })
  })

  test('B-035: クックパッドのタイトルは最後の「 by 」の前を料理名にする。「 by 」が無ければ「｜」の前。文字参照は戻し、100文字まで', () => {
    const named = (title: string) => readLinkPage(og({ 'og:title': title }), COOKPAD)?.name
    expect(named('Stand by me カレー by たろう｜ブログ')).toBe('Stand by me カレー')
    expect(named(' 肉じゃが ｜クックパッド')).toBe('肉じゃが')
    expect(named('肉じゃが')).toBe('肉じゃが')
    expect(named('鮭&amp;きのこ by a')).toBe('鮭&きのこ')
    expect(named(`${'あ'.repeat(99)} い by a`)).toBe('あ'.repeat(99))
    expect(named(`  ${'あ'.repeat(101)} by a`)).toBe('あ'.repeat(100))
  })

  test('B-036: クックパッドのタイトルから料理名が取れなければ名前は空。公開のアドレスでない画像は使わない。名前も写真も無ければ何も入れない', () => {
    expect(readLinkPage(og({ 'og:title': ' by アイミ', 'og:image': COOKPAD_CARD }), COOKPAD)).toMatchObject({
      name: null,
      imageUrl: COOKPAD_CARD,
    })
    expect(readLinkPage(og({ 'og:title': '肉じゃが', 'og:image': 'http://127.0.0.1/a.jpg' }), COOKPAD)?.imageUrl).toBeNull()
    expect(readLinkPage(og({ 'og:title': '｜クックパッド', 'og:image': 'javascript:alert(1)' }), COOKPAD)).toBeNull()
    expect(readLinkPage('<html><head><title>Cookpad</title></head></html>', COOKPAD)).toBeNull()
  })

  test('B-037: クックパッドでも Recipe のあるページは Recipe を読み、理由は付けない', () => {
    const html = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Recipe', name: '肉じゃが', recipeIngredient: ['豚バラ肉 200g'] })}</script>${premiumHtml}`
    expect(readLinkPage(html, COOKPAD)).toMatchObject({
      name: '肉じゃが',
      ingredientSource: { from: 'lines', text: '豚バラ肉 200g' },
      imageUrl: COOKPAD_CARD,
      missingReason: null,
    })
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
  missingReason: fc.constantFrom(null, 'cookpad-without-recipe' as const),
})
const links = ['https://www.instagram.com/p/A/', 'https://www.instagram.com/p/A/?igsh=x', 'https://www.instagram.com/p/B/', null]
const names = ['', '親子丼', ' 親子丼 ', 'カレー']
const registered = fc.array(
  fc.record({ id: fc.uuid(), name: fc.constantFrom(...names), referenceUrl: fc.constantFrom(...links) }),
  { maxLength: 6 },
)

describe('プロパティ(P)', () => {
  test('P-004: 切るときの正方形は、いつも画像の内側に収まる', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4000 }), fc.integer({ min: 1, max: 4000 }), (width, height) => {
        const crop = photoCrop('https://og-image.cookpad.com/x', width, height)
        if (!crop) return
        expect(crop.x).toBeGreaterThanOrEqual(0)
        expect(crop.x + crop.size).toBeLessThanOrEqual(width)
        expect(crop.y + crop.size).toBeLessThanOrEqual(height)
      }),
      run,
    )
  })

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
