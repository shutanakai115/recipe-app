import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { publicHttpUrl, readRecipePage, readYield } from './recipe-import'

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

const page = (...blocks: string[]) =>
  `<html><head>${blocks.map((b) => `<script type="application/ld+json">${b}</script>`).join('')}</head></html>`

describe('レシピのページを読む', () => {
  test('クラシルのページ(保存した実物)から料理名・何人分・材料・画像を読む', () => {
    const url = 'https://www.kurashiru.com/recipes/82b3201b-29f4-4db9-9fbb-82a1ce16d247'
    const recipe = readRecipePage(fixture('kurashiru-nikujaga.html'), url)
    expect(recipe?.name).toBe('基本の肉じゃが')
    expect(recipe?.servings).toBe(2)
    expect(recipe?.ingredients.slice(0, 3)).toEqual([
      { name: '豚こま切れ肉', amount: 200, unit: 'g' },
      { name: 'じゃがいも', amount: 3, unit: '個' },
      { name: 'にんじん', amount: 1, unit: '本' },
    ])
    expect(recipe?.ingredients).toContainEqual({ name: 'しょうゆ', amount: 2, unit: '大さじ' })
    expect(recipe?.ingredients).toContainEqual({ name: 'サラダ油', amount: null, unit: '適量' })
    expect(recipe?.ingredients).toHaveLength(11)
    expect(recipe?.imageUrl).toMatch(/^https:\/\/video\.kurashiru\.com\/.+\.jpg/)
  })

  test('Recipe の無いページ(白ごはん.com の保存した実物)は何も読まない', () => {
    expect(readRecipePage(fixture('sirogohan-renkon.html'), 'https://www.sirogohan.com/recipe/renkonts/')).toBeNull()
  })

  test('@graph の中の Recipe を読む', () => {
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
      servings: 2,
      ingredients: [{ name: 'キャベツ', amount: 0.25, unit: '個' }],
      imageUrl: null,
    })
  })

  test('配列の JSON-LD・型が配列の Recipe・別のブロックのあとの Recipe も読む', () => {
    const html = page(
      JSON.stringify({ '@type': 'BreadcrumbList' }),
      JSON.stringify([{ '@type': 'Organization' }, { '@type': ['Recipe', 'NewsArticle'], name: 'カレー' }]),
    )
    expect(readRecipePage(html, 'https://example.com/')?.name).toBe('カレー')
  })

  test('mainEntity に入れ子の Recipe も読む', () => {
    const html = page(JSON.stringify({ '@type': 'WebPage', mainEntity: { '@type': 'http://schema.org/Recipe', name: '親子丼' } }))
    expect(readRecipePage(html, 'https://example.com/')?.name).toBe('親子丼')
  })

  test('壊れた JSON-LD は飛ばす', () => {
    const html = page('{ "@type": "Recipe", ', JSON.stringify({ '@type': 'Recipe', name: '豚汁' }))
    expect(readRecipePage(html, 'https://example.com/')?.name).toBe('豚汁')
  })

  test('文字参照とタグをほどく', () => {
    const html = page(
      JSON.stringify({ '@type': 'Recipe', name: 'トマト&amp;卵炒め', recipeIngredient: ['<b>卵</b> 2個', '塩&nbsp;少々'] }),
    )
    const recipe = readRecipePage(html, 'https://example.com/')
    expect(recipe?.name).toBe('トマト&卵炒め')
    expect(recipe?.ingredients).toEqual([
      { name: '卵', amount: 2, unit: '個' },
      { name: '塩', amount: null, unit: '少々' },
    ])
  })

  test('画像は image(文字・ImageObject・配列)、無ければ og:image。相対の URL はページから解く', () => {
    const base = 'https://example.com/recipes/1'
    const withImage = (image: unknown) => page(JSON.stringify({ '@type': 'Recipe', name: 'x', image }))
    expect(readRecipePage(withImage('/img/a.jpg'), base)?.imageUrl).toBe('https://example.com/img/a.jpg')
    expect(readRecipePage(withImage({ '@type': 'ImageObject', url: 'https://cdn.example.com/b.jpg' }), base)?.imageUrl).toBe(
      'https://cdn.example.com/b.jpg',
    )
    expect(readRecipePage(withImage(['javascript:alert(1)', 'https://cdn.example.com/c.jpg']), base)?.imageUrl).toBe(
      'https://cdn.example.com/c.jpg',
    )
    const og = `<meta content="https://cdn.example.com/og.jpg?a=1&amp;b=2" property="og:image">${page(JSON.stringify({ '@type': 'Recipe', name: 'x' }))}`
    expect(readRecipePage(og, base)?.imageUrl).toBe('https://cdn.example.com/og.jpg?a=1&b=2')
  })
})

describe('何人分を読む', () => {
  const cases: [unknown, number | null][] = [
    ['2人分', 2],
    ['4 servings', 4],
    ['２人前', 2],
    ['2〜3人分', 2],
    [3, 3],
    [['2', '2人前'], 2],
    [['約', '4人分'], 4],
    ['作りやすい分量', null],
    ['100 cookies', null],
    [undefined, null],
  ]
  test.each(cases)('%j → %j', (value, expected) => {
    expect(readYield(value)).toBe(expected)
  })
})

describe('取りに行ってよい URL', () => {
  test.each([
    'https://cookpad.com/jp/recipes/17535149',
    'http://www.kurashiru.com/recipes/x',
    'https://example.com:443/a',
  ])('%s は行く', (url) => {
    expect(publicHttpUrl(url)).not.toBeNull()
  })

  test.each([
    'ftp://example.com/a',
    'file:///etc/passwd',
    'http://localhost:3210/api/me',
    'http://foo.localhost/',
    'http://127.0.0.1/',
    'http://2130706433/',
    'http://0x7f.1/',
    'http://10.0.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://metadata.google.internal/',
    'http://[::1]/',
    'http://router/',
    'http://nas.local/',
    'https://example.com:8443/',
    'https://user:pass@example.com/',
    'not a url',
  ])('%s は行かない', (url) => {
    expect(publicHttpUrl(url)).toBeNull()
  })
})
