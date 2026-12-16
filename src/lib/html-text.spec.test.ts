import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { decodeEntities } from './html-text'

describe('振る舞い(B)', () => {
  test('B-001: よく出る名前の文字参照(&amp; &lt; &gt; &quot; &apos; &nbsp;)を文字に戻す。大文字でも戻す', () => {
    expect(decodeEntities('&amp;&lt;&gt;&quot;&apos;&nbsp;')).toBe('&<>"\' ')
    expect(decodeEntities('&AMP;')).toBe('&')
  })

  test('B-002: 番号の文字参照(10進・16進)を文字に戻す', () => {
    expect(decodeEntities('&#39;&#x1F35A;&#X41;')).toBe("'🍚A")
  })

  test('B-003: 知らない名前・0・範囲外の番号・セミコロンの無いものはそのまま残す', () => {
    expect(decodeEntities('&foo; &#0; &#x110000; &#1114112; &amp')).toBe('&foo; &#0; &#x110000; &#1114112; &amp')
  })
})

const run = { seed: 20261216, numRuns: 500 }

describe('プロパティ(P)', () => {
  test('P-001: & を含まない文字は変わらない', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme' }).filter((s) => !s.includes('&')), (s) => {
        expect(decodeEntities(s)).toBe(s)
      }),
      run,
    )
  })

  test('P-002: どの文字も、16進の文字参照にしてから戻すと元に戻る', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 0x10ffff }).filter((n) => n < 0xd800 || n > 0xdfff), (n) => {
        expect(decodeEntities(`&#x${n.toString(16)};`)).toBe(String.fromCodePoint(n))
        expect(decodeEntities(`&#${n};`)).toBe(String.fromCodePoint(n))
      }),
      run,
    )
  })
})
