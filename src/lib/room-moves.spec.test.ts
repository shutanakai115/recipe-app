import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { type RoomMove, type Stop, enterMove, launchMove, phaseAt, programMove,
  pullMove, roomMove, totalMs, visitMove } from './room-moves'

const tv: Stop = { surface: 'screen', column: 0 }
const shelf: Stop = { surface: 'book', column: 1 }
const counter: Stop = { surface: 'board', column: 2 }
const fridge: Stop = { surface: 'memo', column: 3 }
const phone: Stop = { surface: 'phone', column: 4 }

const kinds = (move: RoomMove | null) => move?.phases.map((p) => p.kind)
const ms = (move: RoomMove | null, kind: string) => move?.phases.find((p) => p.kind === kind)?.ms

describe('振る舞い(B)', () => {
  test('B-001: タブを移ると、元のページが家具に戻って閉じ、部屋を引いて渡り、行き先の家具が開いてページが広がる', () => {
    expect(kinds(roomMove(tv, shelf, false))).toEqual(['shrink', 'close', 'travel', 'open', 'grow'])
    expect(kinds(roomMove(shelf, tv, false))).toEqual(['shrink', 'close', 'travel', 'open', 'grow'])
  })

  test('B-002: テレビは消え、本は閉じ、メモは扉に戻る。電話のページは受話器の絵に巻き戻るだけで、閉じる段は無い', () => {
    expect(ms(roomMove(tv, phone, false), 'close')).toBe(220)
    expect(ms(roomMove(shelf, phone, false), 'close')).toBe(440)
    expect(ms(roomMove(fridge, phone, false), 'close')).toBe(140)
    expect(kinds(roomMove(phone, tv, false))).toEqual(['shrink', 'travel', 'open', 'grow'])
  })

  test('B-003: テレビはついてから、本は棚から出て開いてから、メモは字が浮かんでから、ページが広がる。電話は、そのままページが広がる', () => {
    expect(ms(roomMove(phone, tv, false), 'open')).toBe(280)
    expect(ms(roomMove(phone, shelf, false), 'open')).toBe(400)
    expect(ms(roomMove(tv, fridge, false), 'open')).toBe(140)
    expect(kinds(roomMove(tv, phone, false))).toEqual(['shrink', 'close', 'travel', 'grow'])
  })

  test('B-004: ページが行き先に変わるのは、元のページが家具に戻りきって、部屋を渡りはじめるとき', () => {
    const move = roomMove(tv, fridge, false)
    expect(move?.turnAt).toBe(2)
    expect(move?.phases[2]?.kind).toBe('travel')
    expect(roomMove(phone, tv, false)?.turnAt).toBe(1)
  })

  test('B-005: 遠いタブへ移るほど、部屋を渡る時間が長い', () => {
    expect(ms(roomMove(tv, shelf, false), 'travel')).toBe(400)
    expect(ms(roomMove(tv, fridge, false), 'travel')).toBe(480)
    expect(ms(roomMove(phone, tv, false), 'travel')).toBe(520)
  })

  test('B-006: タブの移動は、1.2秒から1.8秒で終わる', () => {
    expect(totalMs(roomMove(tv, shelf, false)!)).toBe(1700)
    expect(totalMs(roomMove(phone, fridge, false)!)).toBe(1560)
    expect(totalMs(roomMove(shelf, tv, false)!)).toBe(1800)
  })

  test('B-007: いまのタブをもう一度押しても、動かない', () => {
    expect(roomMove(shelf, shelf, false)).toBeNull()
    expect(roomMove(shelf, shelf, true)).toBeNull()
  })

  test('B-008: 動きを減らす設定では、短いフェードで切り替え、消えきったところでページが変わる', () => {
    const move = roomMove(tv, phone, true)
    expect(move?.phases).toEqual([
      { kind: 'fade-out', ms: 120 },
      { kind: 'fade-in', ms: 160 },
    ])
    expect(move?.turnAt).toBe(1)
  })

  test('B-009: アプリを予定(/)で開いたときだけ、部屋を見せてからテレビに寄り、テレビがついて予定に入る。2秒以内', () => {
    const move = launchMove('/', false)
    expect(kinds(move)).toEqual(['hold', 'travel', 'open', 'grow'])
    expect(move?.turnAt).toBeNull()
    expect(totalMs(move!)).toBe(1520)
    expect(launchMove('/dishes', false)).toBeNull()
    expect(launchMove('/', true)).toBeNull()
  })

  test('B-010: 動きの途中の時刻からは、いまの段とその進み具合がわかり、終わりを過ぎたら最後の段の終わり', () => {
    const move = roomMove(tv, shelf, false)!
    expect(phaseAt(move, 0)).toEqual({ index: 0, progress: 0 })
    expect(phaseAt(move, 150)).toEqual({ index: 0, progress: 0.5 })
    expect(phaseAt(move, 300)).toEqual({ index: 1, progress: 0 })
    expect(phaseAt(move, 1700)).toEqual({ index: 4, progress: 1 })
    expect(phaseAt(move, 99999)).toEqual({ index: 4, progress: 1 })
    expect(phaseAt(move, -10)).toEqual({ index: 0, progress: 0 })
  })

  test('B-011: 献立に追加(＋)を押すと、元のページが家具に戻って閉じ、調理台へ渡り、まな板のカードが浮いてシートに広がる', () => {
    const out = visitMove(fridge, counter, false)?.out ?? null
    expect(kinds(out)).toEqual(['shrink', 'close', 'travel', 'open', 'grow'])
    expect(ms(out, 'close')).toBe(140)
    expect(ms(out, 'open')).toBe(200)
    expect(ms(out, 'grow')).toBe(420)
    expect(out?.phases[out.turnAt!]?.kind).toBe('travel')
  })

  test('B-012: 献立に追加のシートを閉じると、シートがまな板のカードに戻って置かれ、元の家具へ渡ってページが広がる', () => {
    const back = visitMove(fridge, counter, false)?.back ?? null
    expect(kinds(back)).toEqual(['shrink', 'close', 'travel', 'open', 'grow'])
    expect(ms(back, 'shrink')).toBe(380)
    expect(ms(back, 'close')).toBe(160)
    expect(ms(back, 'open')).toBe(140)
    expect(ms(back, 'grow')).toBe(480)
  })

  test('B-013: 調理台への行き来は、行きも帰りも1.2秒から1.8秒で終わる', () => {
    expect(totalMs(visitMove(tv, counter, false)!.out)).toBe(1580)
    expect(totalMs(visitMove(shelf, counter, false)!.out)).toBe(1760)
    expect(totalMs(visitMove(phone, counter, false)!.out)).toBe(1600)
    expect(totalMs(visitMove(phone, counter, false)!.back)).toBe(1460)
    expect(totalMs(visitMove(shelf, counter, false)!.back)).toBe(1720)
  })

  test('B-014: 動きを減らす設定では、部屋を通らず、その場で献立に追加のシートが開く', () => {
    expect(visitMove(tv, counter, true)).toBeNull()
    expect(visitMove(phone, counter, true)).toBeNull()
  })

  test('B-015: 行き先がいまいる家具なら、行き来しない', () => {
    expect(visitMove(counter, counter, false)).toBeNull()
  })

  test('B-016: シェフのボタンを押すと、元のページが家具に戻って閉じ、部屋の全体まで引いて止まる。ページは変わらない', () => {
    const move = pullMove(shelf, false)
    expect(kinds(move)).toEqual(['shrink', 'close', 'travel'])
    expect(ms(move, 'close')).toBe(440)
    expect(move?.turnAt).toBeNull()
    expect(kinds(pullMove(phone, false))).toEqual(['shrink', 'travel'])
  })

  test('B-017: 部屋で物かタブを押すと、その家具に寄って開き、ページが広がる。ページが変わるのは寄りはじめるとき', () => {
    const move = enterMove(fridge, false)
    expect(kinds(move)).toEqual(['travel', 'open', 'grow'])
    expect(ms(move, 'open')).toBe(140)
    expect(ms(move, 'grow')).toBe(480)
    expect(move?.turnAt).toBe(0)
    expect(kinds(enterMove(phone, false))).toEqual(['travel', 'grow'])
    expect(kinds(enterMove(counter, false))).toEqual(['travel', 'open', 'grow'])
  })

  test('B-018: 部屋へ引くのも、部屋から寄るのも、1秒から1.3秒で終わる', () => {
    expect(totalMs(pullMove(shelf, false)!)).toBe(1260)
    expect(totalMs(pullMove(tv, false)!)).toBe(1040)
    expect(totalMs(enterMove(shelf, false)!)).toBe(1300)
    expect(totalMs(enterMove(phone, false)!)).toBe(1000)
  })

  test('B-019: 動きを減らす設定では、部屋はその場で出て、物を押すとその場でページが変わる', () => {
    expect(pullMove(tv, true)).toBeNull()
    expect(enterMove(tv, true)).toBeNull()
  })

  test('B-020: 番組のページは、部屋の全体を見せてからテレビに寄り、テレビがついて番組に入る。2秒以内', () => {
    const move = programMove(false)
    expect(kinds(move)).toEqual(['hold', 'travel', 'open', 'grow'])
    expect(move?.turnAt).toBeNull()
    expect(totalMs(move!)).toBe(1920)
  })

  test('B-021: 動きを減らす設定では、番組のページは部屋を通らず番組から始まる', () => {
    expect(programMove(true)).toBeNull()
  })
})

const stop = fc.constantFrom(tv, shelf, counter, fridge, phone)
const run = { seed: 20261219, numRuns: 300 }

describe('プロパティ(P)', () => {
  test('P-001: 部屋のどの家具からどの家具へ移っても(調理台との行き来も)、1.2秒から1.8秒で終わり、ページが変わるのは部屋を渡りはじめるとき', () => {
    fc.assert(
      fc.property(stop, stop, (from, to) => {
        fc.pre(from.column !== to.column)
        const move = roomMove(from, to, false)!
        expect(totalMs(move)).toBeGreaterThanOrEqual(1200)
        expect(totalMs(move)).toBeLessThanOrEqual(1800)
        expect(move.phases[move.turnAt!]?.kind).toBe('travel')
        expect(move.phases.every((p) => p.ms > 0)).toBe(true)
      }),
      run,
    )
  })

  test('P-002: 時刻が進むと、段は戻らず、同じ段の中では進み具合も戻らない', () => {
    fc.assert(
      fc.property(stop, stop, fc.boolean(), fc.integer({ min: -100, max: 2000 }), fc.integer({ min: 0, max: 400 }), (from, to, reduced, t, dt) => {
        fc.pre(from.column !== to.column)
        const move = roomMove(from, to, reduced)!
        const a = phaseAt(move, t)
        const b = phaseAt(move, t + dt)
        expect(b.index).toBeGreaterThanOrEqual(a.index)
        if (a.index === b.index) expect(b.progress).toBeGreaterThanOrEqual(a.progress)
        expect(a.progress).toBeGreaterThanOrEqual(0)
        expect(a.progress).toBeLessThanOrEqual(1)
      }),
      run,
    )
  })

  test('P-003: どの家具から部屋へ引いても、最後は部屋を渡りきって止まり、どの家具へ寄っても、ページが変わるのは寄りはじめるとき', () => {
    fc.assert(
      fc.property(stop, (at) => {
        const pull = pullMove(at, false)!
        const enter = enterMove(at, false)!
        expect(pull.phases.at(-1)?.kind).toBe('travel')
        expect(enter.phases[enter.turnAt!]?.kind).toBe('travel')
        for (const move of [pull, enter]) {
          expect(totalMs(move)).toBeGreaterThanOrEqual(1000)
          expect(totalMs(move)).toBeLessThanOrEqual(1300)
          expect(move.phases.every((p) => p.ms > 0)).toBe(true)
        }
      }),
      run,
    )
  })
})
