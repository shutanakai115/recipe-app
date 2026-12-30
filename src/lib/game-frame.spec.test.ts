import { describe, expect, test } from 'vitest'
import { frameAncestors, gameTarget, isGameOrigin, leaveMessage, navMessage, opensInFrame, readyMessage, tabFrom } from './game-frame'

const GAMES = [
  'https://uwai.uwagoto.com',
  'https://stg-uwai.uwagoto.com',
  'https://pr-534-uwai.uwagoto.workers.dev',
  'https://studio.uwagoto.com',
  'https://pr-534-studio.uwagoto.workers.dev',
]
const OTHERS = [
  'https://example.com',
  'http://uwai.uwagoto.com',
  'https://uwai.uwagoto.com.example.com',
  'https://search.uwagoto.com',
  'https://uwai-uwagoto.com',
  'https://jisui-log.uwagoto.workers.dev',
  'https://pr-534-uwai.uwagoto.workers.dev.example.com',
  'https://studio.uwagoto.com.example.com',
  'https://evil.example.com/https://uwai.uwagoto.com',
  'https://evil.example.com/https://studio.uwagoto.com',
  'https://evil.example.com/https://pr-534-uwai.uwagoto.workers.dev',
  'https://evil.example.com/https://pr-534-studio.uwagoto.workers.dev',
  'https://pr-534-studio.uwagoto.workers.dev.example.com',
]
const LOCAL = ['http://localhost:5173', 'http://127.0.0.1:5173']

describe('振る舞い(B)', () => {
  test('B-001: 話す相手は、ゲームの本番・staging・studio と、その PR プレビューだけ', () => {
    for (const origin of GAMES) expect(isGameOrigin(origin, false), origin).toBe(true)
    for (const origin of [...OTHERS, ...LOCAL]) expect(isGameOrigin(origin, false), origin).toBe(false)
  })

  test('B-002: 開発中だけ、手元で動くゲームとも話す', () => {
    for (const origin of [...GAMES, ...LOCAL]) expect(isGameOrigin(origin, true), origin).toBe(true)
    for (const origin of [
      ...OTHERS,
      'http://localhost',
      'http://localhost:5173.example.com',
      'https://evil.example.com/http://localhost:5173',
    ])
      expect(isGameOrigin(origin, true), origin).toBe(false)
  })

  test('B-003: 親がゲームなら、その origin にだけ送る。ゲームでない親には送らない', () => {
    expect(gameTarget('https://uwai.uwagoto.com', false)).toBe('https://uwai.uwagoto.com')
    expect(gameTarget('https://example.com', false)).toBeNull()
  })

  test('B-004: 親の origin を教えないブラウザでは、宛先を絞らずに送る', () => {
    expect(gameTarget(undefined, false)).toBe('*')
  })

  test('B-005: 読み込みが済むと uwai:ready、ページを出すと frame:nav、去るときに frame:leave を送る', () => {
    expect(readyMessage).toEqual({ type: 'uwai:ready' })
    expect(navMessage('ひげの料理教室', 'https://cooking.uwagoto.com/cook/hige')).toEqual({
      type: 'frame:nav',
      canGoBack: false,
      title: 'ひげの料理教室',
      url: 'https://cooking.uwagoto.com/cook/hige',
    })
    expect(leaveMessage(3)).toEqual({ type: 'frame:leave', tab: 3 })
  })

  test('B-006: タブの番号は、ゲームから届いた frame:tab からだけ受け取る', () => {
    const origin = 'https://uwai.uwagoto.com'
    expect(tabFrom({ origin, data: { type: 'frame:tab', id: 3 } }, false)).toBe(3)
    expect(tabFrom({ origin: 'https://example.com', data: { type: 'frame:tab', id: 3 } }, false)).toBeNull()
    expect(tabFrom({ origin, data: { type: 'uwai:state', id: 3 } }, false)).toBeNull()
    expect(tabFrom({ origin, data: { type: 'frame:tab', id: '3' } }, false)).toBeNull()
    expect(tabFrom({ origin, data: null }, false)).toBeNull()
    expect(tabFrom({ origin, data: undefined }, false)).toBeNull()
    expect(tabFrom({ origin: 'http://localhost:5173', data: { type: 'frame:tab', id: 3 } }, true)).toBe(3)
  })

  test('B-007: 番組のページを埋め込めるのは、ゲームの origin だけ。開発中だけ、手元で動くゲームも埋め込める', () => {
    const games =
      'frame-ancestors https://uwai.uwagoto.com https://stg-uwai.uwagoto.com https://studio.uwagoto.com https://*.uwagoto.workers.dev'
    expect(frameAncestors(false)).toBe(games)
    expect(frameAncestors(true)).toBe(`${games} http://localhost:* http://127.0.0.1:*`)
  })

  test('B-008: 番組のページは、埋め込みとして開いたときだけ出す。アドレスを直接開いても出さない', () => {
    expect(opensInFrame('iframe')).toBe(true)
    for (const dest of ['document', 'empty', 'object', 'embed']) expect(opensInFrame(dest), dest).toBe(false)
  })

  test('B-009: 開き方を教えない古いブラウザには、サーバーでは断らない', () => {
    expect(opensInFrame(undefined)).toBe(true)
  })
})
