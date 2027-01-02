import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  CHANNEL_COUNT,
  FPS,
  SWITCHED_ON,
  type Viewing,
  broadcastOf,
  broadcasts,
  channelOf,
  knobAngle,
  playedTo,
  readTouch,
  shownOn,
  stepScene,
  turnChannel,
} from './hige-bangumi'

const tuneTo = (channel: number): Viewing => {
  let viewing = SWITCHED_ON
  while (channelOf(viewing) !== channel) viewing = turnChannel(viewing, 1)
  return viewing
}
const broadcast = (channel: number) => broadcastOf(tuneTo(channel))!
const secondsOf = (channel: number) => broadcast(channel).scenes.reduce((sum, scene) => sum + scene.frames, 0) / FPS
const captions = (channel: number) =>
  broadcast(channel).scenes.map(({ kind, caption }) => (caption ? `${caption.tab}/${caption.lines.join('')}` : kind))
const at = (channel: number, seconds: number) => shownOn(playedTo(tuneTo(channel), seconds))!

describe('振る舞い(B)', () => {
  test('B-001: つけたときは1チャンネルの頭から始まり、番組名が出る', () => {
    expect(channelOf(SWITCHED_ON)).toBe(1)
    expect(shownOn(SWITCHED_ON)).toMatchObject({ index: 0, title: true, caption: null })
  })

  test('B-002: 番組が映るのは1・3・5・8だけで、ほかは砂嵐', () => {
    const on = Array.from({ length: CHANNEL_COUNT }, (_, i) => i + 1).filter((c) => broadcastOf(tuneTo(c)))
    expect(on).toEqual([1, 3, 5, 8])
    expect(shownOn(tuneTo(2))).toBeNull()
  })

  test('B-003: 1は生放送の第58回、3・5・8は再放送の第56・57・55回', () => {
    expect([1, 3, 5, 8].map((c) => [broadcast(c).episode, broadcast(c).rerun])).toEqual([
      [58, false],
      [56, true],
      [57, true],
      [55, true],
    ])
    expect(broadcasts().map((b) => b.episode)).toEqual([58, 56, 57, 55])
  })

  test('B-004: 場面は、材料・入れる物を順に1つずつ・できあがり・おたより・先生のひとことの順。第58回は2つ目を入れる所が砂嵐で見えない', () => {
    expect(captions(1)).toEqual([
      '今日の材料/牛',
      '作り方/砂糖を入れる',
      'static',
      '作り方/よくまぜる',
      'できあがり/牛の煮物',
      '番組へのおたより/先週のキーワードは「竹」。すぐわかりました！',
      '先生のひとこと/今日のキーワードも、わかったかな？',
    ])
    expect(captions(3)).toEqual([
      '今日の材料/雲丹',
      '作り方/塩を入れる',
      '作り方/酢を入れる',
      'できあがり/雲丹の酢の物',
      '番組へのおたより/先週のキーワード「熊」、娘と当てました。',
      '先生のひとこと/今日のキーワードも、わかったかな？',
    ])
    expect(captions(5)).toEqual([
      '今日の材料/蛸',
      '作り方/砂糖を入れる',
      '作り方/しょうゆを入れる',
      'できあがり/蛸の甘辛煮',
      '番組へのおたより/先週の「犬」は、むずかしかったです。',
      '先生のひとこと/今日のキーワードも、わかったかな？',
    ])
    expect(captions(8)).toEqual([
      '今日の材料/鴨',
      '作り方/酢を入れる',
      '作り方/砂糖を入れる',
      'できあがり/鴨の甘酢',
      '番組へのおたより/キーワードのコーナー、今日からですね。楽しみです！',
      '先生のひとこと/今日のキーワードは、わかったかな？',
    ])
  })

  test('B-005: 第58回の文字は、砂嵐で見えない調味料の名前を出さず、材料を「牛肉」と呼ばない', () => {
    const words = JSON.stringify(broadcast(1))
    for (const hidden of ['塩', '酢', 'しょうゆ', 'みそ', '牛肉']) expect(words).not.toContain(hidden)
  })

  test('B-006: つまみは8の次に1へ、逆向きなら1の次に8へ回る', () => {
    expect(channelOf(turnChannel(tuneTo(8), 1))).toBe(1)
    expect(channelOf(turnChannel(SWITCHED_ON, -1))).toBe(8)
  })

  test('B-007: チャンネルを変えると、番組の頭から始まる', () => {
    const away = turnChannel(playedTo(SWITCHED_ON, 12), 1)
    expect(turnChannel(away, -1)).toEqual(SWITCHED_ON)
  })

  test('B-008: 最後の場面の次は最初に、最初の場面の前は最後に回る', () => {
    const last = stepScene(SWITCHED_ON, -1)
    expect(shownOn(last)!.scene.kind).toBe('closing')
    expect(shownOn(stepScene(last, 1))!.index).toBe(0)
  })

  test('B-009: 砂嵐のチャンネルでは場面が動かない', () => {
    expect(stepScene(tuneTo(2), 1)).toEqual(tuneTo(2))
  })

  test('B-010: 左へ40pxより大きく払うと次のチャンネル、右へ払うと前のチャンネル', () => {
    const screen = { left: 10, width: 300 }
    const swipe = (to: number) => readTouch({ from: 200, to, heldMs: 399 }, screen)
    expect(swipe(159)).toEqual({ kind: 'channel', by: 1 })
    expect(swipe(241)).toEqual({ kind: 'channel', by: -1 })
    expect(swipe(160)).toMatchObject({ kind: 'scene' })
    expect(swipe(240)).toMatchObject({ kind: 'scene' })
  })

  test('B-011: 画面の右半分を押すと次の場面、左半分を押すと前の場面', () => {
    const screen = { left: 10, width: 300 }
    expect(readTouch({ from: 161, to: 161, heldMs: 0 }, screen)).toEqual({ kind: 'scene', by: 1 })
    expect(readTouch({ from: 160, to: 160, heldMs: 0 }, screen)).toEqual({ kind: 'scene', by: -1 })
  })

  test('B-012: 0.4秒以上押していたときは、指を離しても場面もチャンネルも動かない', () => {
    const screen = { left: 10, width: 300 }
    expect(readTouch({ from: 161, to: 161, heldMs: 400 }, screen)).toEqual({ kind: 'rest' })
    expect(readTouch({ from: 200, to: 100, heldMs: 400 }, screen)).toEqual({ kind: 'rest' })
  })

  test('B-013: つまみの目盛りは1が左端、8が右端で、1つごとに34度', () => {
    expect(knobAngle(SWITCHED_ON)).toBe(-119)
    expect(knobAngle(tuneTo(2))).toBe(-85)
    expect(knobAngle(tuneTo(8))).toBe(119)
  })

  test('B-014: 番組名は2秒で消え、今日の材料に替わる', () => {
    expect(at(1, 1.99)).toMatchObject({ title: true, caption: null })
    expect(at(1, 2)).toMatchObject({ title: false, caption: { tab: '今日の材料', lines: ['牛'] } })
    expect(at(1, 5.1)).toMatchObject({ index: 1, title: false, caption: { tab: '作り方', lines: ['砂糖を入れる'] } })
  })

  test('B-015: 字幕は、先生が話している間だけ出る', () => {
    expect([3.87, 3.88, 4.94, 4.95].map((seconds) => at(3, seconds).subtitle)).toEqual([null, 'いたっ！', 'いたっ！', null])
    expect(at(3, 5.35).subtitle).toBe('塩を入れます！')
    const quiet = broadcasts().flatMap((b) => b.scenes.filter((scene) => ['static', 'letter', 'closing'].includes(scene.kind)))
    expect(quiet.map((scene) => scene.subtitles)).toEqual(quiet.map(() => []))
  })

  test('B-016: 番組の長さは、第58回が約32秒、再放送が約28秒', () => {
    expect([1, 3, 5, 8].map((c) => Math.round(secondsOf(c)))).toEqual([32, 28, 28, 28])
  })

  test('B-017: 場面を飛ばすと、その場面の頭のコマに着く', () => {
    const next = stepScene(SWITCHED_ON, 1)
    expect(Math.floor(next.at * FPS)).toBe(120)
    expect(Math.floor(stepScene(next, 1).at * FPS)).toBe(230)
  })
})

const run = { seed: 20261231, numRuns: 500 }
const by = fc.constantFrom(1 as const, -1 as const)

describe('プロパティ(P)', () => {
  test('P-001: どう回しても、つまみは回した向きに動き、同じチャンネルなら同じ目盛りを指す', () => {
    const dialAngle = (angle: number) => ((angle % 360) + 360) % 360
    fc.assert(
      fc.property(fc.array(by, { maxLength: 40 }), (turns) => {
        let viewing = SWITCHED_ON
        for (const turn of turns) {
          const next = turnChannel(viewing, turn)
          expect(Math.sign(knobAngle(next) - knobAngle(viewing))).toBe(turn)
          expect(dialAngle(knobAngle(next))).toBe(dialAngle(-119 + (channelOf(next) - 1) * 34))
          viewing = next
        }
      }),
      run,
    )
  })

  test('P-002: どう操作しても、番組のチャンネルには必ず場面が映る', () => {
    const op = fc.oneof(
      fc.record({ kind: fc.constantFrom('channel' as const, 'scene' as const), by }),
      fc.record({ kind: fc.constant('play' as const), seconds: fc.double({ min: 0, max: 40, noNaN: true }) }),
    )
    fc.assert(
      fc.property(fc.array(op, { maxLength: 60 }), (ops) => {
        let viewing = SWITCHED_ON
        for (const o of ops) {
          if (o.kind === 'play') viewing = playedTo(viewing, o.seconds)
          else viewing = o.kind === 'channel' ? turnChannel(viewing, o.by) : stepScene(viewing, o.by)
          expect(shownOn(viewing) !== null).toBe(broadcastOf(viewing) !== null)
        }
      }),
      run,
    )
  })

  test('P-003: どこまで見ていても、場面を1つ飛ばすと、ちょうど隣の場面に着く', () => {
    fc.assert(
      fc.property(fc.constantFrom(1, 3, 5, 8), fc.double({ min: 0, max: 40, noNaN: true }), by, (channel, seconds, step) => {
        const viewing = playedTo(tuneTo(channel), seconds)
        const count = broadcast(channel).scenes.length
        expect(shownOn(stepScene(viewing, step))!.index).toBe((shownOn(viewing)!.index + step + count) % count)
      }),
      run,
    )
  })
})
