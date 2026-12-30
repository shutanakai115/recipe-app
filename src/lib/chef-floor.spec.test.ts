import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { type Box, canStand } from './chef-floor'

const TV: Box = { x: 0, y: 550, w: 150, h: 200 }
const PHONE: Box = { x: 240, y: 550, w: 150, h: 200 }
const ROOM = [TV, PHONE]
const run = { seed: 20261228, numRuns: 500 }

describe('振る舞い(B)', () => {
  test('B-001: シェフは家具の裏に立たない。背の低い赤ちゃんがテレビや電話に隠れて見えなくなることはない', () => {
    expect(canStand({ x: 60, y: 694 }, ROOM, 1)).toBe(false)
    expect(canStand({ x: 300, y: 694 }, ROOM, 1)).toBe(false)
    expect(canStand({ x: 60, y: 551 }, ROOM, 1)).toBe(false)
  })

  test('B-002: 家具より奥、家具と家具のあいだ、家具の手前には立てる', () => {
    expect(canStand({ x: 60, y: 550 }, ROOM, 1)).toBe(true)
    expect(canStand({ x: 195, y: 694 }, ROOM, 1)).toBe(true)
    expect(canStand({ x: 60, y: 762 }, ROOM, 1)).toBe(true)
  })

  test('B-003: 家具とのすき間は画面の幅に合わせて広がり、横に6、手前に12あける', () => {
    expect(canStand({ x: 156, y: 694 }, ROOM, 1)).toBe(true)
    expect(canStand({ x: 155, y: 694 }, ROOM, 1)).toBe(false)
    expect(canStand({ x: 234, y: 694 }, ROOM, 1)).toBe(true)
    expect(canStand({ x: 235, y: 694 }, ROOM, 1)).toBe(false)
    expect(canStand({ x: 60, y: 761 }, ROOM, 1)).toBe(false)

    expect(canStand({ x: 162, y: 694 }, ROOM, 2)).toBe(true)
    expect(canStand({ x: 161, y: 694 }, ROOM, 2)).toBe(false)
    expect(canStand({ x: 228, y: 694 }, ROOM, 2)).toBe(true)
    expect(canStand({ x: 229, y: 694 }, ROOM, 2)).toBe(false)
    expect(canStand({ x: 60, y: 774 }, ROOM, 2)).toBe(true)
    expect(canStand({ x: 60, y: 773 }, ROOM, 2)).toBe(false)
  })
})

describe('性質(P)', () => {
  test('P-001: どの大きさのシェフも、立った場所で1つの家具に体の半分より多く隠されない', () => {
    const at = fc.record({ x: fc.integer({ min: 0, max: 390 }), y: fc.integer({ min: 430, max: 780 }) })
    const size = fc.record({ w: fc.integer({ min: 40, max: 200 }), h: fc.integer({ min: 60, max: 210 }) })
    const overlap = (a: number, aLength: number, b: number, bLength: number) =>
      Math.max(0, Math.min(a + aLength, b + bLength) - Math.max(a, b))
    fc.assert(
      fc.property(at, size, (feet, { w, h }) => {
        fc.pre(canStand(feet, ROOM, 1))
        for (const o of ROOM.filter((o) => o.y + o.h > feet.y)) {
          const hidden = overlap(feet.x - w / 2, w, o.x, o.w) * overlap(feet.y - h, h, o.y, o.h)
          expect(hidden).toBeLessThanOrEqual((w * h) / 2)
        }
      }),
      run,
    )
  })
})
