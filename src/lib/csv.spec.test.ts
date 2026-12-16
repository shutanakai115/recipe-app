import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { parseCsv } from './csv'

describe('振る舞い(B)', () => {
  test('B-001: カンマで列に、改行で行に分ける', () => {
    expect(parseCsv('料理名,品目\n親子丼,主食\n')).toEqual([
      ['料理名', '品目'],
      ['親子丼', '主食'],
    ])
  })

  test('B-002: "" で囲んだ列の中のカンマと改行は、列の中身として残る', () => {
    expect(parseCsv('"鶏もも肉 1枚\n玉ねぎ 1/2個","焼く, 煮る"')).toEqual([['鶏もも肉 1枚\n玉ねぎ 1/2個', '焼く, 煮る']])
  })

  test('B-003: 囲みの中の "" は " 1つになる', () => {
    expect(parseCsv('"「""映え""」サラダ",副菜')).toEqual([['「"映え"」サラダ', '副菜']])
  })

  test('B-004: 囲んでいない列の途中の " は、そのまま文字として残る', () => {
    expect(parseCsv('ピザ 10"サイズ,主食')).toEqual([['ピザ 10"サイズ', '主食']])
  })

  test('B-005: Windows の改行(CRLF)と古い Mac の改行(CR)でも行に分ける', () => {
    expect(parseCsv('a,b\r\nc,d\re,f')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
      ['e', 'f'],
    ])
  })

  test('B-006: BOM(見えない印)は読み飛ばす', () => {
    expect(parseCsv('\uFEFF料理名\n親子丼')).toEqual([['料理名'], ['親子丼']])
  })

  test('B-007: 行の最後のカンマのあとは空の列になり、空の行は空の列1つの行になる', () => {
    expect(parseCsv('親子丼,\n\n""')).toEqual([['親子丼', ''], [''], ['']])
  })

  test('B-008: 空の文は行が無い', () => {
    expect(parseCsv('')).toEqual([])
  })
})

const field = fc.string({ unit: fc.constantFrom('a', 'あ', ',', '"', '\n', '\r', ' ') })
const table = fc.array(fc.array(field, { minLength: 1, maxLength: 5 }), { minLength: 1, maxLength: 6 })

const needsQuotes = (text: string, row: string[]) => /[",\n\r]/.test(text) || (row.length === 1 && text === '')
const quote = (text: string) => `"${text.replaceAll('"', '""')}"`

const run = { seed: 20261216, numRuns: 500 }

describe('プロパティ(P)', () => {
  test('P-001: 必要な列を "" で囲んで書いた表は、読み直すと元の表に戻る', () => {
    fc.assert(
      fc.property(table, fc.boolean(), fc.constantFrom('\n', '\r\n'), fc.boolean(), (rows, quoteAll, newline, trailing) => {
        const text = rows
          .map((row) => row.map((cell) => (quoteAll || needsQuotes(cell, row) ? quote(cell) : cell)).join(','))
          .join(newline)
        expect(parseCsv(text + (trailing ? newline : ''))).toEqual(rows)
      }),
      run,
    )
  })
})
