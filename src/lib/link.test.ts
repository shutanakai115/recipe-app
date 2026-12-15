import { describe, expect, test } from 'vitest'
import { classifyLink, linkFromText, normalizeLink } from './link'

describe('classifyLink', () => {
  test.each([
    ['https://www.instagram.com/reel/C1abcDEF/', 'instagram-reel', 'Instagram リール'],
    ['https://instagram.com/reels/C1abcDEF/', 'instagram-reel', 'Instagram リール'],
    ['https://www.instagram.com/p/C1abcDEF/', 'instagram-post', 'Instagram 投稿'],
    ['https://www.instagram.com/share/reel/BAabc/', 'instagram-reel', 'Instagram リール'],
    ['https://www.instagram.com/share/p/BAabc/', 'instagram-post', 'Instagram 投稿'],
    ['https://www.instagram.com/cook.taro_1/reel/C1abcDEF/', 'instagram-reel', 'Instagram リール'],
    ['https://www.instagram.com/cook.taro_1/p/C1abcDEF/', 'instagram-post', 'Instagram 投稿'],
    ['https://cookpad.com/jp/recipes/123456', 'cookpad', 'Cookpad'],
    ['https://www.youtube.com/watch?v=abc', 'youtube', 'YouTube'],
    ['https://m.youtube.com/shorts/abc', 'youtube', 'YouTube'],
    ['https://youtu.be/abc', 'youtube', 'YouTube'],
    ['https://www.kurashiru.com/recipes/1', 'web', 'kurashiru.com'],
  ])('%s → %s', (url, kind, label) => {
    expect(classifyLink(url)).toEqual({ kind, label })
  })

  test('instagram のプロフィールはリールでも投稿でもなくホスト名で出す', () => {
    expect(classifyLink('https://www.instagram.com/someone/')).toEqual({
      kind: 'web',
      label: 'instagram.com',
    })
  })

  test('ホスト名の末尾が似ているだけの別サイトは cookpad にしない', () => {
    expect(classifyLink('https://notcookpad.com/x').kind).toBe('web')
  })
})

describe('normalizeLink', () => {
  test('utm_* igsh igshid si fbclid を外し、ほかの引数は残す', () => {
    const result = normalizeLink(
      'https://www.instagram.com/reel/C1abc/?igsh=xyz&igshid=1&utm_source=ig&utm_medium=share&fbclid=f&keep=1',
    )
    expect(result).toEqual({ ok: true, url: 'https://www.instagram.com/reel/C1abc/?keep=1' })
  })

  test('youtu.be の si を外すと ? も消える', () => {
    expect(normalizeLink('https://youtu.be/abc?si=tracking')).toEqual({
      ok: true,
      url: 'https://youtu.be/abc',
    })
  })

  test('youtube の v は残す', () => {
    expect(normalizeLink('https://www.youtube.com/watch?v=abc&si=x')).toEqual({
      ok: true,
      url: 'https://www.youtube.com/watch?v=abc',
    })
  })

  test('前後の空白を落とす', () => {
    expect(normalizeLink('  https://cookpad.com/jp/recipes/1  ')).toEqual({
      ok: true,
      url: 'https://cookpad.com/jp/recipes/1',
    })
  })

  test.each(['javascript:alert(1)', 'ftp://example.com/x', 'data:text/html,hi', 'file:///etc/passwd'])(
    '%s は弾く',
    (url) => {
      expect(normalizeLink(url).ok).toBe(false)
    },
  )

  test('URL でない文字列は弾く', () => {
    expect(normalizeLink('肉じゃが').ok).toBe(false)
  })
})

describe('linkFromText', () => {
  test('リンクだけの文字はリンクだけ', () => {
    expect(linkFromText('https://www.instagram.com/reel/abc/?igsh=x')).toEqual({
      url: 'https://www.instagram.com/reel/abc/',
      title: null,
    })
  })

  test('前に題があれば料理名の候補にする', () => {
    expect(linkFromText('簡単！回鍋肉 by たろう\nhttps://cookpad.com/jp/recipes/1')).toEqual({
      url: 'https://cookpad.com/jp/recipes/1',
      title: '簡単！回鍋肉 by たろう',
    })
  })

  test('リンクが無ければ null', () => {
    expect(linkFromText('肉じゃが')).toBeNull()
    expect(linkFromText('')).toBeNull()
  })
})
