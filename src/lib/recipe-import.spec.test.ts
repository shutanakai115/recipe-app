import { readFileSync } from 'node:fs'
import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { RECIPE_STEPS_MAX, publicHttpUrl, readRecipePage, readYield } from './recipe-import'

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

const page = (...blocks: string[]) =>
  `<html><head>${blocks.map((b) => `<script type="application/ld+json">${b}</script>`).join('')}</head></html>`
const recipe = (fields: Record<string, unknown>) => page(JSON.stringify({ '@type': 'Recipe', ...fields }))
const BASE = 'https://example.com/recipes/1'

describe('振る舞い(B)', () => {
  test('B-001: クラシルのページ(保存した実物)から料理名・何人分・材料の文・作り方・画像を読む', () => {
    const url = 'https://www.kurashiru.com/recipes/82b3201b-29f4-4db9-9fbb-82a1ce16d247'
    const draft = readRecipePage(fixture('kurashiru-nikujaga.html'), url)
    expect(draft).toMatchObject({ name: '基本の肉じゃが', referenceUrl: url, servings: 2, tagIds: [] })
    const steps = draft?.memo?.split('\n')
    expect(steps).toHaveLength(7)
    expect(steps?.slice(0, 3)).toEqual([
      '1. じゃがいもは皮をむいて芽を取り除いておきます。にんじんはヘタを切り落として皮をむいておきます。玉ねぎは根元を切り落としておきます。',
      '2. じゃがいも、にんじんは乱切りにします。玉ねぎは1cm幅のくし切りにします。',
      '3. 豚こま切れ肉は一口大に切ります。',
    ])
    expect(steps?.at(-1)).toBe('7. 器に盛り付けて完成です。')
    expect(draft?.ingredientSource?.from).toBe('lines')
    expect(draft?.ingredientSource?.text.split('\n')).toEqual([
      '豚こま切れ肉 200g',
      'じゃがいも 3個',
      'にんじん 1本',
      '玉ねぎ 1個',
      '水 200ml',
      'しょうゆ 大さじ2',
      '料理酒 大さじ2',
      'みりん 大さじ2',
      '顆粒和風だし 大さじ1/2',
      '三温糖 大さじ2',
      'サラダ油 適量',
    ])
    expect(draft?.imageUrl).toBe(
      'https://video.kurashiru.com/production/videos/82b3201b-29f4-4db9-9fbb-82a1ce16d247/compressed_thumbnail_square_large.jpg?1797094023',
    )
  })

  test('B-002: Recipe の無いページ(白ごはん.com の保存した実物)は何も読まない', () => {
    expect(readRecipePage(fixture('sirogohan-renkon.html'), 'https://www.sirogohan.com/recipe/renkonts/')).toBeNull()
  })

  test('B-003: @graph の中の Recipe を読む。品目は入れない。手順(recipeInstructions)が無ければ作り方も入れない', () => {
    const html = page(
      JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          { '@type': 'WebSite', name: 'サイト' },
          { '@type': 'Recipe', name: '回鍋肉', recipeYield: '2人分', recipeIngredient: ['キャベツ 1/4個'] },
        ],
      }),
    )
    expect(readRecipePage(html, 'https://example.com/r/1')).toEqual({
      name: '回鍋肉',
      referenceUrl: 'https://example.com/r/1',
      tagIds: [],
      servings: 2,
      ingredientSource: { from: 'lines', text: 'キャベツ 1/4個' },
      memo: null,
      imageUrl: null,
      missingReason: null,
    })
  })

  test('B-004: 配列の JSON-LD・型が配列の Recipe・別のブロックのあとの Recipe も読む', () => {
    const html = page(
      JSON.stringify({ '@type': 'BreadcrumbList' }),
      JSON.stringify([{ '@type': 'Organization' }, { '@type': ['Recipe', 'NewsArticle'], name: 'カレー' }]),
    )
    expect(readRecipePage(html, BASE)?.name).toBe('カレー')
  })

  test('B-005: mainEntity に入れ子の Recipe も読む。型は schema.org の URL で書いてあってもよい', () => {
    const html = page(JSON.stringify({ '@type': 'WebPage', mainEntity: { '@type': 'http://schema.org/Recipe', name: '親子丼' } }))
    expect(readRecipePage(html, BASE)?.name).toBe('親子丼')
    expect(readRecipePage(page(JSON.stringify({ '@type': 'schema:Recipe', name: '豚汁' })), BASE)?.name).toBe('豚汁')
    expect(readRecipePage(page(JSON.stringify({ '@type': 'RecipeCollection', name: 'x' })), BASE)).toBeNull()
    expect(readRecipePage(page(JSON.stringify({ '@type': 'NotRecipe', name: 'x' })), BASE)).toBeNull()
    expect(readRecipePage(page(JSON.stringify({ '@type': 'a\nhttp://schema.org/Recipe', name: '改行' })), BASE)?.name).toBe('改行')
    const withOthers = { '@type': 'WebPage', image: null, publisher: { '@type': 'Organization' }, mainEntity: { '@type': 'Recipe', name: '豚汁' } }
    expect(readRecipePage(page('null', JSON.stringify(withOthers)), BASE)?.name).toBe('豚汁')
  })

  test('B-006: 7段より深くに入れ子の Recipe は探さない', () => {
    const nest = (depth: number) => {
      let node: unknown = { '@type': 'Recipe', name: '深い' }
      for (let i = 0; i < depth; i++) node = { child: node }
      return page(JSON.stringify(node))
    }
    expect(readRecipePage(nest(6), BASE)?.name).toBe('深い')
    expect(readRecipePage(nest(7), BASE)).toBeNull()
    expect(readRecipePage(page(JSON.stringify([[[[[[{ '@type': 'Recipe', name: '配列' }]]]]]])), BASE)?.name).toBe('配列')
    expect(readRecipePage(page(JSON.stringify([[[[[[[{ '@type': 'Recipe', name: '配列' }]]]]]]])), BASE)).toBeNull()
  })

  test('B-007: 壊れた JSON-LD は飛ばす。コメントや CDATA で囲まれた JSON-LD も読む', () => {
    expect(readRecipePage(page('{ "@type": "Recipe", ', JSON.stringify({ '@type': 'Recipe', name: '豚汁' })), BASE)?.name).toBe('豚汁')
    const body = JSON.stringify({ '@type': 'Recipe', name: '豚汁' })
    expect(readRecipePage(page(`\n  <!-- ${body} -->  \n`), BASE)?.name).toBe('豚汁')
    expect(readRecipePage(page(`\n  <![CDATA[${body}]]>\n  `), BASE)?.name).toBe('豚汁')
  })

  test('B-008: script の書き方(属性の順・引用符・大文字・閉じタグの空白)が違っても JSON-LD を読む', () => {
    const body = JSON.stringify({ '@type': 'Recipe', name: '豚汁' })
    for (const html of [
      `<script id="a" type = 'application/ld+json' async>${body}</script>`,
      `<SCRIPT type=application/ld+json>${body}</SCRIPT >`,
      `<script\ntype="application/ld+json">${body}</script>`,
    ]) {
      expect(readRecipePage(html, BASE)?.name, html).toBe('豚汁')
    }
    expect(readRecipePage(`<script type="application/json">${body}</script>`, BASE)).toBeNull()
    expect(readRecipePage(`<scripts type="application/ld+json">${body}</script>`, BASE)).toBeNull()
  })

  test('B-009: 料理名などの文字の中にあるコメントの印は、囲みとみなさず消さない', () => {
    const inner = JSON.stringify({ '@type': 'Recipe', name: '矢印 --> 豚汁' })
    expect(readRecipePage(page(`<!-- ${inner} -->`), BASE)?.name).toBe('矢印 --> 豚汁')
    expect(readRecipePage(page(JSON.stringify({ '@type': 'Recipe', name: 'a <!-- b' })), BASE)?.name).toBe('a <!-- b')
  })

  test('B-010: 文字参照とタグをほどく', () => {
    const draft = readRecipePage(recipe({ name: 'トマト&amp;卵炒め', recipeIngredient: ['<b>卵</b> 2個', '塩&nbsp;少々'] }), BASE)
    expect(draft?.name).toBe('トマト&卵炒め')
    expect(draft?.ingredientSource?.text).toBe('卵 2個\n塩 少々')
  })

  test('B-011: 料理名は100文字まで。文字でない・空の料理名は読まない', () => {
    expect(readRecipePage(recipe({ name: `${'あ'.repeat(99)} い` }), BASE)?.name).toBe('あ'.repeat(99))
    expect(readRecipePage(recipe({ name: ` ${'あ'.repeat(101)}` }), BASE)?.name).toBe('あ'.repeat(100))
    expect(readRecipePage(recipe({ name: 3 }), BASE)?.name).toBeNull()
    expect(readRecipePage(recipe({ name: ' <br> ' }), BASE)?.name).toBeNull()
  })

  test('B-012: 材料の文は1行に1つ。改行で区切った文字の材料欄も、ingredients の欄も読む。空の行と文字でない値は落とす', () => {
    expect(readRecipePage(recipe({ recipeIngredient: '卵 2個\r\n\n 塩 少々 ' }), BASE)?.ingredientSource?.text).toBe('卵 2個\n塩 少々')
    expect(readRecipePage(recipe({ ingredients: ['卵 2個', 3, null, ' '] }), BASE)?.ingredientSource?.text).toBe('卵 2個')
    expect(readRecipePage(recipe({ recipeIngredient: [] }), BASE)?.ingredientSource).toBeNull()
    expect(readRecipePage(recipe({ recipeIngredient: 3 }), BASE)?.ingredientSource).toBeNull()
  })

  test('B-013: 何人分は recipeYield、無ければ yield から読む', () => {
    expect(readRecipePage(recipe({ recipeYield: '3人分', yield: '4人分' }), BASE)?.servings).toBe(3)
    expect(readRecipePage(recipe({ yield: '4人分' }), BASE)?.servings).toBe(4)
  })

  test('B-014: 何人分は最初に読めた1〜20の整数。全角の数字も読み、幅は少ない方', () => {
    const cases: [unknown, number | null][] = [
      ['2人分', 2],
      ['4 servings', 4],
      ['２人前', 2],
      ['2〜3人分', 2],
      [3, 3],
      [2.6, 3],
      [['2', '2人前'], 2],
      [['約', '4人分'], 4],
      ['1人分', 1],
      ['20人分', 20],
      ['21人分', null],
      [0, null],
      ['作りやすい分量', null],
      ['100 cookies', null],
      [undefined, null],
      [{ value: 2 }, null],
    ]
    for (const [value, expected] of cases) expect(readYield(value), JSON.stringify(value)).toBe(expected)
  })

  test('B-015: 画像は image(文字・ImageObject の url か contentUrl・配列)、無ければ og:image。相対の URL はページから解く', () => {
    const withImage = (image: unknown) => recipe({ name: 'x', image })
    expect(readRecipePage(withImage(' /img/a.jpg '), BASE)?.imageUrl).toBe('https://example.com/img/a.jpg')
    expect(readRecipePage(withImage('http://cdn.example.com/e.jpg'), BASE)?.imageUrl).toBe('http://cdn.example.com/e.jpg')
    expect(readRecipePage(withImage({ '@type': 'ImageObject', url: 'https://cdn.example.com/b.jpg' }), BASE)?.imageUrl).toBe(
      'https://cdn.example.com/b.jpg',
    )
    expect(readRecipePage(withImage({ contentUrl: 'https://cdn.example.com/d.jpg' }), BASE)?.imageUrl).toBe(
      'https://cdn.example.com/d.jpg',
    )
    expect(readRecipePage(withImage(['javascript:alert(1)', 3, { url: 4 }, 'https://cdn.example.com/c.jpg']), BASE)?.imageUrl).toBe(
      'https://cdn.example.com/c.jpg',
    )
    expect(readRecipePage(withImage('a.jpg?x=1&amp;y=2'), BASE)?.imageUrl).toBe('https://example.com/recipes/a.jpg?x=1&y=2')
    expect(readRecipePage(withImage('http://[bad/'), BASE)?.imageUrl).toBeNull()
  })

  test('B-016: image で読めなければ og:image を使う。属性の順・引用符の種類・大文字は問わない', () => {
    const body = recipe({ name: 'x', image: 'ftp://a/b.jpg' })
    expect(readRecipePage(`<meta content="https://cdn.example.com/og.jpg?a=1&amp;b=2" property="og:image">${body}`, BASE)?.imageUrl).toBe(
      'https://cdn.example.com/og.jpg?a=1&b=2',
    )
    expect(readRecipePage(`<META PROPERTY = 'og:image' CONTENT = '/og.jpg'>${body}`, BASE)?.imageUrl).toBe('https://example.com/og.jpg')
    expect(
      readRecipePage(
        `<meta property="og:image:width" content="https://x.example/w.jpg"><meta property="og:image" content="javascript:x"><meta property="og:image"><meta property="og:image" content="https://cdn.example.com/2.jpg">${body}`,
        BASE,
      )?.imageUrl,
    ).toBe('https://cdn.example.com/2.jpg')
    expect(readRecipePage(`<meta name="og:image" content="https://x.example/n.jpg">${body}`, BASE)?.imageUrl).toBeNull()
  })

  test('B-017: 下書きのリンクは、ページのリンクから追跡用の値を消したもの。http(s) でなければ入れない', () => {
    expect(readRecipePage(recipe({ name: 'x' }), 'https://example.com/r?utm_source=x&id=1')?.referenceUrl).toBe(
      'https://example.com/r?id=1',
    )
    expect(readRecipePage(recipe({ name: 'x' }), 'ftp://example.com/r')?.referenceUrl).toBeNull()
  })

  test('B-018: 取りに行くのは、公開の http(s) のアドレスだけ', () => {
    for (const url of [
      'https://cookpad.com/jp/recipes/17535149',
      'http://www.kurashiru.com/recipes/x',
      'https://example.com:443/a',
      'https://1password.com/',
      'https://web3.example2/',
    ]) {
      expect(publicHttpUrl(url)?.toString(), url).toBe(new URL(url).toString())
    }
  })

  test('B-019: 手元の機械・家や会社の中のアドレス・IP アドレス・ポートや名前つきのアドレスには取りに行かない', () => {
    for (const url of [
      'ftp://example.com/a',
      'file:///etc/passwd',
      'http://localhost:3210/api/me',
      'http://localhost./',
      'http://foo.localhost/',
      'http://foo.localhost./',
      'http://127.0.0.1/',
      'http://2130706433/',
      'http://0x7f.1/',
      'http://10.0.0.1/',
      'http://169.254.169.254/latest/meta-data/',
      'http://metadata.google.internal/',
      'http://[::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://[::ffff:10.0.0.1]/',
      'http://[fd00::1]/',
      'http://[fe80::1]/',
      'http://NAS.LOCAL/',
      'http://Foo.LocalHost/',
      'http://Router.Home.Arpa/',
      'http://０x7f.0.0.1/',
      'http://router/',
      'http://nas.local/',
      'http://pc.lan/',
      'http://printer.home.arpa/',
      'http://wiki.corp/',
      'http://portal.intranet/',
      'https://example.com:8443/',
      'https://user:pass@example.com/',
      'https://user@example.com/',
      'https://:pass@example.com/',
      'not a url',
    ]) {
      expect(publicHttpUrl(url), url).toBeNull()
    }
  })

  test('B-020: クックパッドのページ(保存した JSON-LD)から作り方を読む。手順ごとに番号をふった1行にし、手順の中の改行は空白にする', () => {
    const draft = readRecipePage(fixture('cookpad-nikujaga-jsonld.html'), 'https://cookpad.com/jp/recipes/22453438')
    expect(draft).toMatchObject({ name: '肉じゃが', servings: 4 })
    expect(draft?.ingredientSource?.text.split('\n')).toHaveLength(10)
    expect(draft?.memo).toBe(
      [
        '1. じゃがいも、にんじんを一口大に切る。(じゃがいもは水にさらす)玉ねぎはくし切りに。 お肉もお好きな大きさに切る。 。',
        '2. しらたきはさっと茹でて切る。 お鍋にサラダ油を入れて、にんじん、玉ねぎを炒める。',
        '3. お肉とじゃがいも、砂糖、醤油、みりんの順に入れてざっと混ぜる。 (具材に色がつくように)',
        '4. 出汁を入れて落し蓋をする。(強火)',
        '5. 白滝入れて10分したら混ぜて、さらに10分煮込む',
      ].join('\n'),
    )
  })

  test('B-021: 手順は文字か HowToStep。HowToStep は text、無ければ name を読む。空の手順と文字でない値は落とす', () => {
    const steps = (recipeInstructions: unknown) => readRecipePage(recipe({ recipeInstructions }), BASE)?.memo
    expect(steps(['切る', '煮る'])).toBe('1. 切る\n2. 煮る')
    expect(
      steps([
        { '@type': 'HowToStep', text: '切る', name: '下ごしらえ' },
        { '@type': 'HowToStep', name: '煮る' },
        { '@type': 'HowToStep', text: ' <p></p> ' },
        { '@type': 'HowToStep', name: 3 },
        { '@type': 'HowToStep', text: 4 },
        null,
        5,
        ' ',
        '盛る',
      ]),
    ).toBe('1. 切る\n2. 煮る\n3. 盛る')
    expect(steps([])).toBeNull()
    expect(steps([{ '@type': 'HowToStep' }, ''])).toBeNull()
    expect(steps(3)).toBeNull()
  })

  test('B-022: 見出しつきの手順(HowToSection)は、中の手順に続けて番号をふる。見出しは手順にしない', () => {
    const memo = readRecipePage(
      recipe({
        recipeInstructions: [
          { '@type': 'HowToSection', name: 'たれ', itemListElement: [{ '@type': 'HowToStep', text: '混ぜる' }, { '@type': 'HowToStep', text: '置く' }] },
          { '@type': 'HowToSection', name: '仕上げ', itemListElement: { '@type': 'HowToStep', text: '焼く' } },
          { '@type': 'HowToStep', name: '盛る', itemListElement: [{ '@type': 'HowToDirection', text: '皿に盛る' }] },
        ],
      }),
      BASE,
    )?.memo
    expect(memo).toBe('1. 混ぜる\n2. 置く\n3. 焼く\n4. 皿に盛る')
  })

  test('B-023: 1つの文で書いた作り方は、改行と <br> ごとに手順に分ける。タグと文字参照はほどき、空の行は落とす', () => {
    const memo = readRecipePage(
      recipe({ recipeInstructions: '<b>卵</b>を割る\r\n\n塩&amp;こしょう<br>焼く<br />返す<BR/>  <br>&nbsp;\n盛る' }),
      BASE,
    )?.memo
    expect(memo).toBe('1. 卵 を割る\n2. 塩&こしょう\n3. 焼く\n4. 返す\n5. 盛る')
    expect(readRecipePage(recipe({ recipeInstructions: [' <br> \n '] }), BASE)?.memo).toBeNull()
  })

  test('B-024: 作り方は3000文字まで。入りきらない手順とそれより後の手順は入れない。最初の手順が入りきらなければ3000文字で切る', () => {
    const steps = (...recipeInstructions: string[]) => readRecipePage(recipe({ recipeInstructions }), BASE)?.memo
    const first = 'あ'.repeat(10)
    const fits = steps(first, 'い'.repeat(RECIPE_STEPS_MAX - 17))
    expect(fits).toHaveLength(RECIPE_STEPS_MAX)
    expect(fits?.split('\n')).toHaveLength(2)
    expect(steps(first, 'い'.repeat(RECIPE_STEPS_MAX - 16), 'う')).toBe(`1. ${first}`)
    expect(steps('あ'.repeat(RECIPE_STEPS_MAX), 'う')).toBe(`1. ${'あ'.repeat(RECIPE_STEPS_MAX - 3)}`)
  })

  test('B-025: 7段より深くに入れ子の手順は読まない', () => {
    const steps = (recipeInstructions: unknown) => readRecipePage(recipe({ recipeInstructions }), BASE)?.memo
    const inArrays = (depth: number) => {
      let node: unknown = '切る'
      for (let i = 0; i < depth; i++) node = [node]
      return node
    }
    const inSections = (depth: number) => {
      let node: unknown = { text: '切る' }
      for (let i = 0; i < depth; i++) node = { name: '見出し', itemListElement: node }
      return node
    }
    expect(steps(inArrays(6))).toBe('1. 切る')
    expect(steps(inArrays(7))).toBeNull()
    expect(steps(inSections(6))).toBe('1. 切る')
    expect(steps(inSections(7))).toBeNull()
  })

  test('B-026: クラシルのページは大きい版の og:image(800px)を使い、無ければ image(400px)。ほかのサイトは image を先に使う', () => {
    const page = (image: string, og: string | null) =>
      `${og ? `<meta property="og:image" content="${og}">` : ''}${recipe({ name: 'x', image })}`
    const kurashiru = 'https://video.kurashiru.com/production/videos/f7d9/compressed_thumbnail_square_'
    const normal = `${kurashiru}normal.jpg?1796921226`
    const large = `${kurashiru}large.jpg?1796921226`
    expect(readRecipePage(page(normal, large), 'https://www.kurashiru.com/recipes/f7d9')?.imageUrl).toBe(large)
    expect(readRecipePage(page(normal, large), 'https://kurashiru.com/recipes/f7d9')?.imageUrl).toBe(large)
    expect(readRecipePage(page(normal, null), 'https://www.kurashiru.com/recipes/f7d9')?.imageUrl).toBe(normal)

    const delish = 'https://image.delishkitchen.tv/recipe/1188/1.jpg?version=1721849822'
    expect(readRecipePage(page(`${delish}&w=920`, delish), 'https://delishkitchen.tv/recipes/1188')?.imageUrl).toBe(`${delish}&w=920`)
    expect(readRecipePage(page(normal, large), 'https://notkurashiru.com/recipes/f7d9')?.imageUrl).toBe(normal)
    expect(readRecipePage(page(normal, large), 'https://kurashiru.com.example.net/recipes/f7d9')?.imageUrl).toBe(normal)
  })
})

const run = { seed: 20261216, numRuns: 300 }

describe('プロパティ(P)', () => {
  test('P-001: 何人分は、読めたときはいつも1〜20の整数', () => {
    fc.assert(
      fc.property(fc.oneof(fc.double(), fc.string(), fc.array(fc.oneof(fc.double(), fc.string()), { maxLength: 3 })), (value) => {
        const n = readYield(value)
        if (n !== null) {
          expect(Number.isInteger(n)).toBe(true)
          expect(n).toBeGreaterThanOrEqual(1)
          expect(n).toBeLessThanOrEqual(20)
        }
      }),
      run,
    )
  })

  test('P-002: 材料の文のどの行も、前後に空白の無い1行の文', () => {
    fc.assert(
      fc.property(fc.array(fc.string({ maxLength: 12 }), { maxLength: 6 }), (lines) => {
        const text = readRecipePage(recipe({ recipeIngredient: lines }), BASE)?.ingredientSource?.text
        for (const line of text?.split('\n') ?? []) {
          expect(line).toBe(line.trim())
          expect(line).not.toBe('')
        }
      }),
      run,
    )
  })

  test('P-003: 作り方は3000文字まで、どの行も「番号. 」で始まり、番号は1から1つずつ増える', () => {
    const step = fc.oneof(
      fc.string({ maxLength: 40 }),
      fc.record({ text: fc.string({ maxLength: 40 }) }),
      fc.record({ name: fc.string({ maxLength: 40 }) }),
      fc.record({ name: fc.string(), itemListElement: fc.array(fc.record({ text: fc.string({ maxLength: 40 }) }), { maxLength: 3 }) }),
    )
    fc.assert(
      fc.property(fc.oneof(fc.string({ maxLength: 200 }), fc.array(step, { maxLength: 120 })), (recipeInstructions) => {
        const memo = readRecipePage(recipe({ recipeInstructions }), BASE)?.memo
        if (memo === null || memo === undefined) return
        expect(memo.length).toBeLessThanOrEqual(RECIPE_STEPS_MAX)
        memo.split('\n').forEach((line, i) => expect(line.startsWith(`${i + 1}. `)).toBe(true))
      }),
      run,
    )
  })
})
