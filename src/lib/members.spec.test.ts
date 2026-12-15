import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  MAX_MEMBERS,
  MIN_MEMBERS,
  type Viewer,
  canArchiveMember,
  canRenameMember,
  canRestoreMember,
} from './members'

// 実行可能仕様: メンバーの決まり
// 出どころ(2026-12-14 の会話):
//   「一番最初に招待とかをする人が外す権限だけ持ってる、追加はみんな持ってる」
//   「メンバーの名前を編集する機能もいらない」→「自分の名前だけは編集できるようにしててもいいかな」

const OWNER = 'm0'
const as = (memberId: string): Viewer => ({ memberId, ownerId: OWNER })

describe('振る舞い(B)', () => {
  test('B-001: 持ち主は、ほかのメンバーを外せる', () => {
    expect(canArchiveMember(as(OWNER), 'm1')).toEqual({ ok: true })
  })

  test('B-002: 持ち主でない人は、誰も外せない', () => {
    expect(canArchiveMember(as('m1'), 'm2')).toMatchObject({ ok: false, status: 403 })
    expect(canArchiveMember(as('m1'), 'm1')).toMatchObject({ ok: false, status: 403 })
  })

  test('B-003: 持ち主自身は外せない(家から持ち主がいなくならない)', () => {
    expect(canArchiveMember(as(OWNER), OWNER)).toMatchObject({ ok: false, status: 409 })
  })

  test('B-004: 自分の名前は直せる', () => {
    expect(canRenameMember(as('m1'), 'm1')).toEqual({ ok: true })
    expect(canRenameMember(as(OWNER), OWNER)).toEqual({ ok: true })
  })

  test('B-005: ほかの人の名前は、持ち主でも直せない', () => {
    expect(canRenameMember(as('m1'), OWNER)).toMatchObject({ ok: false, status: 403 })
    expect(canRenameMember(as(OWNER), 'm1')).toMatchObject({ ok: false, status: 403 })
  })

  test('B-006: 外した人を戻せるのは持ち主だけで、8人を超えては戻せない', () => {
    expect(canRestoreMember(as(OWNER), MAX_MEMBERS - 1)).toEqual({ ok: true })
    expect(canRestoreMember(as(OWNER), MAX_MEMBERS)).toMatchObject({ ok: false, status: 409 })
    expect(canRestoreMember(as('m1'), 1)).toMatchObject({ ok: false, status: 403 })
  })
})

// プロパティ(P): 誰がどんな順で操作しても成り立つ性質
// 家の状態を小さなモデルで持ち、can* が許した操作だけを当てていく
type House = { active: Set<string>; archived: Set<string>; names: Map<string, string> }
type Op =
  | { kind: 'archive'; by: string; target: string }
  | { kind: 'restore'; by: string; target: string }
  | { kind: 'rename'; by: string; target: string; name: string }

const ids = Array.from({ length: MAX_MEMBERS + 2 }, (_, i) => `m${i}`)
const memberId = fc.constantFrom(...ids)
const op: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant('archive' as const), by: memberId, target: memberId }),
  fc.record({ kind: fc.constant('restore' as const), by: memberId, target: memberId }),
  fc.record({ kind: fc.constant('rename' as const), by: memberId, target: memberId, name: fc.string() }),
)
const house = fc.integer({ min: MIN_MEMBERS, max: MAX_MEMBERS }).map((n): House => {
  const active = new Set(ids.slice(0, n))
  return { active, archived: new Set(ids.slice(n)), names: new Map(ids.map((id) => [id, id])) }
})

// 戻り値: 状態が変わったか
function apply(h: House, o: Op): boolean {
  if (!h.active.has(o.by)) return false // 外された人は操作できない(端末はログアウト済み)
  const viewer = as(o.by)
  if (o.kind === 'archive') {
    if (!h.active.has(o.target) || !canArchiveMember(viewer, o.target).ok) return false
    h.active.delete(o.target)
    h.archived.add(o.target)
  } else if (o.kind === 'restore') {
    if (!h.archived.has(o.target) || !canRestoreMember(viewer, h.active.size).ok) return false
    h.archived.delete(o.target)
    h.active.add(o.target)
  } else {
    if (!canRenameMember(viewer, o.target).ok) return false
    h.names.set(o.target, o.name)
  }
  return true
}

const run = { seed: 20261215, numRuns: 500 } // 固定シード: 同じコミットでは毎回同じ合否になる

describe('プロパティ(P)', () => {
  test('P-001: どんな操作の並びのあとでも、持ち主は家に残り、人数は1〜8人', () => {
    fc.assert(
      fc.property(house, fc.array(op, { maxLength: 40 }), (h, ops) => {
        for (const o of ops) {
          apply(h, o)
          expect(h.active.has(OWNER)).toBe(true)
          expect(h.active.size).toBeGreaterThanOrEqual(MIN_MEMBERS)
          expect(h.active.size).toBeLessThanOrEqual(MAX_MEMBERS)
        }
      }),
      run,
    )
  })

  test('P-002: 持ち主でない人の操作で、家の顔ぶれは変わらない', () => {
    fc.assert(
      fc.property(house, op, (h, o) => {
        fc.pre(o.by !== OWNER && o.kind !== 'rename')
        const before = [...h.active].sort()
        apply(h, o)
        expect([...h.active].sort()).toEqual(before)
      }),
      run,
    )
  })

  test('P-003: 名前が変わるのは、操作した本人の名前だけ', () => {
    fc.assert(
      fc.property(house, memberId, memberId, fc.string(), (h, by, target, name) => {
        const before = new Map(h.names)
        apply(h, { kind: 'rename', by, target, name })
        for (const id of ids) {
          if (id !== by) expect(h.names.get(id)).toBe(before.get(id))
        }
      }),
      run,
    )
  })
})
