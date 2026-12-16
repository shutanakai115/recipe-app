import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { classifyLink, linkFromText, normalizeLink } from './link'

describe('振る舞い(B)', () => {
  test('B-001: 追跡用の値(utm_*・igsh・igshid・si・fbclid)を消し、ほかの値は残す', () => {
    expect(
      normalizeLink('https://www.instagram.com/reel/C1abc/?igsh=xyz&igshid=1&utm_source=ig&utm_medium=share&fbclid=f&keep=1'),
    ).toEqual({ ok: true, url: 'https://www.instagram.com/reel/C1abc/?keep=1' })
    expect(normalizeLink('https://www.youtube.com/watch?v=abc&si=x')).toEqual({
      ok: true,
      url: 'https://www.youtube.com/watch?v=abc',
    })
  })

  test('B-002: 追跡用の値しか無ければ ? も消える。前後の空白(全角も)も落とす', () => {
    expect(normalizeLink('  https://youtu.be/abc?si=tracking  ')).toEqual({ ok: true, url: 'https://youtu.be/abc' })
    expect(normalizeLink('　https://youtu.be/abc　')).toEqual({ ok: true, url: 'https://youtu.be/abc' })
  })

  test('B-003: http と https のリンクだけ受け付ける', () => {
    expect(normalizeLink('http://example.com/a')).toEqual({ ok: true, url: 'http://example.com/a' })
    for (const url of ['javascript:alert(1)', 'ftp://example.com/x', 'data:text/html,hi', 'file:///etc/passwd']) {
      expect(normalizeLink(url)).toEqual({ ok: false, error: 'http(s) のリンクだけ保存できます' })
    }
  })

  test('B-004: URL の形でない文字は受け付けない', () => {
    expect(normalizeLink('肉じゃが')).toEqual({ ok: false, error: 'URL の形になっていません' })
  })

  test('B-005: インスタの /reel/・/reels/・/share/reel/・/<投稿者>/reel/ はリール', () => {
    for (const url of [
      'https://www.instagram.com/reel/C1abc/',
      'https://instagram.com/reels/C1abc/',
      'https://www.instagram.com/share/reel/BAabc/',
      'https://www.instagram.com/cook.taro_1/reel/C1abc/',
    ]) {
      expect(classifyLink(url)).toEqual({ kind: 'instagram-reel', label: 'Instagram リール' })
    }
  })

  test('B-006: インスタの /p/・/share/p/・/<投稿者>/p/ は投稿', () => {
    for (const url of [
      'https://www.instagram.com/p/C1abc/',
      'https://www.instagram.com/share/p/BAabc/',
      'https://www.instagram.com/cook.taro_1/p/C1abc/',
    ]) {
      expect(classifyLink(url)).toEqual({ kind: 'instagram-post', label: 'Instagram 投稿' })
    }
  })

  test('B-007: インスタのプロフィールや、途中に reel が入るだけのリンクはリールでも投稿でもない', () => {
    expect(classifyLink('https://www.instagram.com/someone/')).toEqual({ kind: 'web', label: 'instagram.com' })
    expect(classifyLink('https://www.instagram.com/a/b/reel/x/').kind).toBe('web')
    expect(classifyLink('https://www.instagram.com/a/b/p/x/').kind).toBe('web')
    expect(classifyLink('https://www.instagram.com/explore/preel/x/').kind).toBe('web')
    expect(classifyLink('https://www.instagram.com/someone/reelsx/').kind).toBe('web')
  })

  test('B-008: Cookpad と YouTube(youtu.be・サブドメインも)は名前で出す', () => {
    expect(classifyLink('https://cookpad.com/jp/recipes/1')).toEqual({ kind: 'cookpad', label: 'Cookpad' })
    expect(classifyLink('https://m.youtube.com/shorts/abc')).toEqual({ kind: 'youtube', label: 'YouTube' })
    expect(classifyLink('https://youtu.be/abc')).toEqual({ kind: 'youtube', label: 'YouTube' })
  })

  test('B-009: ほかのサイトのリンクも受け付け、www. を外したホスト名で出す', () => {
    expect(classifyLink('https://www.kurashiru.com/recipes/1')).toEqual({ kind: 'web', label: 'kurashiru.com' })
    expect(classifyLink('https://reel.example.com/reel/1')).toEqual({ kind: 'web', label: 'reel.example.com' })
    expect(classifyLink('https://awww.example.com/')).toEqual({ kind: 'web', label: 'awww.example.com' })
  })

  test('B-010: ホスト名の末尾が似ているだけの別サイトは、そのサイトとみなさない', () => {
    expect(classifyLink('https://notcookpad.com/x').kind).toBe('web')
    expect(classifyLink('https://notinstagram.com/reel/x/').kind).toBe('web')
  })

  test('B-011: コピーした文から最初のリンクを取り出し、追跡用の値を消す', () => {
    expect(linkFromText('https://www.instagram.com/reel/abc/?igsh=x')).toEqual({
      url: 'https://www.instagram.com/reel/abc/',
      title: null,
    })
    expect(linkFromText('見て http://a.example/1 と https://b.example/2')?.url).toBe('http://a.example/1')
  })

  test('B-012: リンクは空白・< > " 「 」 の手前で終わる', () => {
    for (const end of [' x', '<x', '>x', '"x', '「x', '」x', '\nx']) {
      expect(linkFromText(`https://a.example/1${end}`)?.url).toBe('https://a.example/1')
    }
  })

  test('B-013: リンクの前の文は、空白をつめて100文字までなら料理名の候補にする', () => {
    expect(linkFromText('簡単！回鍋肉  by\tたろう\nhttps://cookpad.com/jp/recipes/1')?.title).toBe('簡単！回鍋肉 by たろう')
    expect(linkFromText(`${'あ'.repeat(100)} https://a.example/`)?.title).toBe('あ'.repeat(100))
    expect(linkFromText(`${'あ'.repeat(101)} https://a.example/`)?.title).toBeNull()
  })

  test('B-014: リンクが無い文、http(s) で始まらない文は何も取り出さない', () => {
    expect(linkFromText('肉じゃが')).toBeNull()
    expect(linkFromText('')).toBeNull()
    expect(linkFromText('ftp://a.example/1')).toBeNull()
    expect(linkFromText('https://')).toBeNull()
    expect(linkFromText('https://[')).toBeNull()
  })
})

const run = { seed: 20261216, numRuns: 500 }
const tracking = fc.constantFrom('igsh', 'igshid', 'si', 'fbclid', 'utm_source', 'utm_medium', 'utm_x')
const keep = fc.constantFrom('v', 'id', 'page', 'q')
const link = fc
  .record({
    host: fc.constantFrom('www.instagram.com', 'youtu.be', 'cookpad.com', 'example.com'),
    path: fc.constantFrom('/reel/abc/', '/p/abc/', '/someone/', '/x'),
    params: fc.array(fc.tuple(fc.oneof(tracking, keep), fc.stringMatching(/^[a-z0-9]{1,6}$/)), { maxLength: 5 }),
  })
  .map(({ host, path, params }) => {
    const url = new URL(`https://${host}${path}`)
    for (const [k, v] of params) url.searchParams.append(k, v)
    return url.toString()
  })

describe('プロパティ(P)', () => {
  test('P-001: 消したあとのリンクに追跡用の値は残らず、もう一度かけても変わらない', () => {
    fc.assert(
      fc.property(link, (raw) => {
        const once = normalizeLink(raw)
        if (!once.ok) throw new Error(raw)
        const keys = [...new URL(once.url).searchParams.keys()]
        expect(keys.filter((k) => k.startsWith('utm_') || ['igsh', 'igshid', 'si', 'fbclid'].includes(k))).toEqual([])
        expect(normalizeLink(once.url)).toEqual(once)
      }),
      run,
    )
  })

  test('P-002: 追跡用の値を消しても、リンクの種類は変わらない', () => {
    fc.assert(
      fc.property(link, (raw) => {
        const once = normalizeLink(raw)
        if (!once.ok) throw new Error(raw)
        expect(classifyLink(once.url)).toEqual(classifyLink(raw))
      }),
      run,
    )
  })
})
