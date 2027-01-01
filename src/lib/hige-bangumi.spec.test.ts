import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  CHANNEL_COUNT,
  SWITCHED_ON,
  type Viewing,
  broadcastOf,
  caption,
  channelOf,
  knobAngle,
  readTouch,
  sceneOf,
  scenesOf,
  stepScene,
  turnChannel,
} from './hige-bangumi'

const tuneTo = (channel: number): Viewing => {
  let viewing = SWITCHED_ON
  while (channelOf(viewing) !== channel) viewing = turnChannel(viewing, 1)
  return viewing
}
const broadcast = (channel: number) => broadcastOf(tuneTo(channel))!
const captions = (channel: number) =>
  scenesOf(broadcast(channel)).map((scene) => {
    const shown = caption(broadcast(channel), scene)
    return shown && `${shown.tab}/${shown.text}`
  })

describe('振る舞い(B)', () => {
  test('B-001: つけたときは1チャンネルの最初の場面が映る', () => {
    expect(channelOf(SWITCHED_ON)).toBe(1)
    expect(sceneOf(SWITCHED_ON)).toEqual({ kind: 'opening' })
  })

  test('B-002: 番組が映るのは1・3・5・8だけで、ほかは砂嵐', () => {
    const on = Array.from({ length: CHANNEL_COUNT }, (_, i) => i + 1).filter((c) => broadcastOf(tuneTo(c)))
    expect(on).toEqual([1, 3, 5, 8])
    expect(sceneOf(tuneTo(2))).toBeNull()
  })

  test('B-003: 1は生放送の第58回、3・5・8は再放送の第56・57・55回', () => {
    expect([1, 3, 5, 8].map((c) => [broadcast(c).episode, broadcast(c).rerun])).toEqual([
      [58, false],
      [56, true],
      [57, true],
      [55, true],
    ])
  })

  test('B-004: 場面は、本日の一品・材料・入れる物を順に1つずつ・できあがり・おたより・先生のひとことの順', () => {
    expect(captions(1)).toEqual([
      '本日の一品/浅蜊の酢みそ和え',
      '今日の材料/浅蜊',
      '作り方/酢を入れる',
      '作り方/塩を入れる',
      '作り方/みそを入れる',
      'できあがり/浅蜊の酢みそ和え',
      'おたより/番組へのおたより',
      null,
    ])
    expect(captions(3)).toEqual([
      '本日の一品/雲丹の酢の物',
      '今日の材料/雲丹',
      '作り方/塩を入れる',
      '作り方/酢を入れる',
      'できあがり/雲丹の酢の物',
      'おたより/番組へのおたより',
      null,
    ])
    expect(captions(5)).toEqual([
      '本日の一品/蛸の酢の物',
      '今日の材料/蛸',
      '作り方/酢を入れる',
      '作り方/塩を入れる',
      'できあがり/蛸の酢の物',
      'おたより/番組へのおたより',
      null,
    ])
    expect(captions(8)).toEqual([
      '本日の一品/鴨の甘酢',
      '今日の材料/鴨',
      '作り方/酢を入れる',
      '作り方/砂糖を入れる',
      'できあがり/鴨の甘酢',
      'おたより/番組へのおたより',
      null,
    ])
  })

  test('B-005: おたよりと先生のひとことは、回ごとに決まった文が出る', () => {
    expect([1, 3, 5, 8].map((c) => broadcast(c).letter)).toEqual([
      ['先週のキーワードは「月」。', 'すぐわかりました！'],
      ['先週のキーワード「熊」、', '娘と当てました。'],
      ['先週の「犬」は、', 'むずかしかったです。'],
      ['キーワードのコーナー、', '今日からですね。楽しみです！'],
    ])
    const mo = ['今日の', 'キーワードも、', 'わかったかな？']
    const wa = ['今日の', 'キーワードは、', 'わかったかな？']
    expect([1, 3, 5, 8].map((c) => broadcast(c).closing)).toEqual([mo, mo, mo, wa])
  })

  test('B-006: つまみは8の次に1へ、逆向きなら1の次に8へ回る', () => {
    expect(channelOf(turnChannel(tuneTo(8), 1))).toBe(1)
    expect(channelOf(turnChannel(SWITCHED_ON, -1))).toBe(8)
  })

  test('B-007: チャンネルを変えると、最初の場面から始まる', () => {
    const away = turnChannel(stepScene(SWITCHED_ON, 1), 1)
    expect(sceneOf(turnChannel(away, -1))).toEqual({ kind: 'opening' })
  })

  test('B-008: 最後の場面の次は最初に、最初の場面の前は最後に回る', () => {
    const last = stepScene(SWITCHED_ON, -1)
    expect(sceneOf(last)).toEqual({ kind: 'closing' })
    expect(sceneOf(stepScene(last, 1))).toEqual({ kind: 'opening' })
  })

  test('B-009: 砂嵐では場面が動かない', () => {
    expect(stepScene(tuneTo(2), 1)).toEqual(tuneTo(2))
  })

  test('B-010: 左へ40pxより大きく払うと次のチャンネル、右へ払うと前のチャンネル', () => {
    const screen = { left: 10, width: 300 }
    expect(readTouch(200, 159, screen)).toEqual({ kind: 'channel', by: 1 })
    expect(readTouch(200, 241, screen)).toEqual({ kind: 'channel', by: -1 })
    expect(readTouch(200, 160, screen)).toMatchObject({ kind: 'scene' })
    expect(readTouch(200, 240, screen)).toMatchObject({ kind: 'scene' })
  })

  test('B-011: 画面の右半分を押すと次の場面、左半分を押すと前の場面', () => {
    const screen = { left: 10, width: 300 }
    expect(readTouch(161, 161, screen)).toEqual({ kind: 'scene', by: 1 })
    expect(readTouch(160, 160, screen)).toEqual({ kind: 'scene', by: -1 })
  })

  test('B-012: つまみの目盛りは1が左端、8が右端で、1つごとに34度', () => {
    expect(knobAngle(SWITCHED_ON)).toBe(-119)
    expect(knobAngle(tuneTo(2))).toBe(-85)
    expect(knobAngle(tuneTo(8))).toBe(119)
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
    const op = fc.record({ kind: fc.constantFrom('channel', 'scene'), by })
    fc.assert(
      fc.property(fc.array(op, { maxLength: 60 }), (ops) => {
        let viewing = SWITCHED_ON
        for (const o of ops) {
          viewing = o.kind === 'channel' ? turnChannel(viewing, o.by) : stepScene(viewing, o.by)
          expect(sceneOf(viewing) !== null).toBe(broadcastOf(viewing) !== null)
        }
      }),
      run,
    )
  })
})
