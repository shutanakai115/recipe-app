import { describe, expect, test } from 'vitest'
import { placeDay } from './place-day'

const today = '2026-12-19'

describe('振る舞い(B)', () => {
  test('B-001: 予定で日を選んでから献立に追加(＋)を押すと、その日が選ばれている', () => {
    expect(placeDay('/', { day: '2026-12-24' }, today)).toBe('2026-12-24')
    expect(placeDay('/', { day: '2026-12-01', view: 'month' }, today)).toBe('2026-12-01')
  })

  test('B-002: 予定で今日を見ているときと、選んだ日が日付として読めないときは、今日が選ばれている', () => {
    expect(placeDay('/', {}, today)).toBe(today)
    expect(placeDay('/', { day: '12/24' }, today)).toBe(today)
  })

  test('B-003: 料理・買い物・設定や料理のページから押すと、今日が選ばれている', () => {
    expect(placeDay('/dishes', {}, today)).toBe(today)
    expect(placeDay('/dishes/d_1', { day: '2026-12-24' }, today)).toBe(today)
    expect(placeDay('/shopping', { day: '2026-12-24' }, today)).toBe(today)
    expect(placeDay('/settings', {}, today)).toBe(today)
  })
})
