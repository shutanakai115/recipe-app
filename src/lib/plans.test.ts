import { describe, expect, test } from 'vitest'
import {
  canUndoOutcome,
  parseOutcomeInput,
  parsePlanInput,
  parsePlanPatch,
  planStatus,
  skipKind,
  suggestDishes,
} from './plans'

describe('献立に追加するシートのおすすめ', () => {
  const date = '2026-12-20'
  const dish = (id: string, liked: number, lastCookedOn: string | null, disliked = false) => ({
    id,
    name: id,
    liked,
    disliked,
    lastCookedOn,
  })

  test('また食べたいかお気に入りが付いていて、苦手が付いていない、14日以上作っていない料理だけ', () => {
    const dishes = [
      dish('ok', 1, '2026-12-06'), // その日のちょうど14日前
      dish('recent', 3, '2026-12-07'), // 13日前
      dish('plain', 0, '2026-09-01'), // 反応はあるが、また食べたい・お気に入りが無い
      dish('disliked', 2, '2026-10-01', true),
      dish('never', 0, null),
    ]
    expect(suggestDishes(dishes, [], date).map((d) => d.id)).toEqual(['ok'])
  })

  test('その日の前後7日に予定のある料理は出さない', () => {
    const dishes = [dish('before', 1, '2026-10-01'), dish('after', 1, '2026-10-01'), dish('far', 1, '2026-10-01')]
    const plans = [
      { dishId: 'before', plannedOn: '2026-12-13' }, // 7日前
      { dishId: 'after', plannedOn: '2026-12-27' }, // 7日後
      { dishId: 'far', plannedOn: '2026-12-28' }, // 8日後
    ]
    expect(suggestDishes(dishes, plans, date).map((d) => d.id)).toEqual(['far'])
  })

  test('また食べたい・お気に入りの多い順、同じなら長く作っていない順', () => {
    const dishes = [dish('b', 2, '2026-11-01'), dish('a', 5, '2026-11-20'), dish('c', 2, '2026-10-01')]
    expect(suggestDishes(dishes, [], date).map((d) => d.id)).toEqual(['a', 'c', 'b'])
  })
})

describe('予定の状態', () => {
  test('状態が空ならまだ決まっていない', () => {
    expect(planStatus({ outcome: null })).toBe('pending')
    expect(planStatus({ outcome: 'other' })).toBe('other')
  })

  test('記録の無い「作らなかった」「別の料理を作った」だけ取り消せる', () => {
    expect(canUndoOutcome({ outcome: 'skipped', cookLogId: null })).toBe(true)
    expect(canUndoOutcome({ outcome: 'other', cookLogId: null })).toBe(true)
    expect(canUndoOutcome({ outcome: 'other', cookLogId: 'l1' })).toBe(false)
    expect(canUndoOutcome({ outcome: null, cookLogId: null })).toBe(false)
  })

  test('作らなかったときの「やめる」は、先の予定なら消し、今日までなら「作らなかった」で残す', () => {
    expect(skipKind('2026-12-16', '2026-12-15')).toBe('delete')
    expect(skipKind('2026-12-15', '2026-12-15')).toBe('skipped')
    expect(skipKind('2026-12-14', '2026-12-15')).toBe('skipped')
  })
})

describe('状態を付ける入力', () => {
  test('作らなかった・取り消し・知らない状態', () => {
    expect(parseOutcomeInput({ outcome: 'skipped' })).toEqual({ ok: true, value: { outcome: 'skipped' } })
    expect(parseOutcomeInput({ outcome: null })).toEqual({ ok: true, value: { outcome: null } })
    expect(parseOutcomeInput({ outcome: 'eaten' }).ok).toBe(false)
    // 作った記録はいただきますで作るので、ここでは受けない
    expect(parseOutcomeInput({ outcome: 'cooked' }).ok).toBe(false)
    expect(parseOutcomeInput({ outcome: 'other' }).ok).toBe(false)
    expect(parseOutcomeInput('skipped').ok).toBe(false)
  })
})

describe('予定の入力', () => {
  test('人数を省くと null(サーバーで家の人数にする)、時間を省くと undefined(サーバーで夕食にする)', () => {
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: ' 回鍋肉 ' })).toEqual({
      ok: true,
      value: { plannedOn: '2026-12-18', dish: { name: '回鍋肉' }, servings: null, mealTagId: undefined },
    })
    expect(parsePlanInput({ plannedOn: '2026-12-18', dishId: 'd1', servings: 3, mealTagId: 'lunch' })).toEqual({
      ok: true,
      value: { plannedOn: '2026-12-18', dish: { id: 'd1' }, servings: 3, mealTagId: 'lunch' },
    })
  })

  test('日付・料理名・人数・時間が正しくなければ通さない', () => {
    expect(parsePlanInput({ plannedOn: '2026-02-30', name: 'x' }).ok).toBe(false)
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: ' ' }).ok).toBe(false)
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: 'x', servings: 0 }).ok).toBe(false)
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: 'x', servings: 1.5 }).ok).toBe(false)
    expect(parsePlanInput({ plannedOn: '2026-12-18', name: 'x', mealTagId: 3 }).ok).toBe(false)
  })

  test('動かすときは日付だけ、人数だけ、時間だけでもよい(時間は空にもできる)', () => {
    expect(parsePlanPatch({ plannedOn: '2026-12-20' })).toEqual({ ok: true, value: { plannedOn: '2026-12-20' } })
    expect(parsePlanPatch({ servings: 3 })).toEqual({ ok: true, value: { servings: 3 } })
    expect(parsePlanPatch({ mealTagId: 'lunch' })).toEqual({ ok: true, value: { mealTagId: 'lunch' } })
    expect(parsePlanPatch({ plannedOn: 'tomorrow' }).ok).toBe(false)
    expect(parsePlanPatch({ servings: 21 }).ok).toBe(false)
  })
})

test('形の読めない送信は「入力が読めませんでした」で断る', () => {
  const unreadable = { ok: false, error: '入力が読めませんでした' }
  for (const raw of [null, undefined, '2026-12-20', 1]) {
    expect(parsePlanInput(raw)).toEqual(unreadable)
    expect(parsePlanPatch(raw)).toEqual(unreadable)
    expect(parseOutcomeInput(raw)).toEqual(unreadable)
  }
})
