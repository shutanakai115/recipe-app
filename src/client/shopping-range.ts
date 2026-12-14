import { createSignal } from 'solid-js'
import type { ShoppingRange } from '~/lib/shopping'

// 買い物リストの期間(今週 / 全部)。この端末で最後に選んだ方を覚え、買い物のタブの件数も同じ期間で数える
const STORAGE_KEY = 'jisui-shopping-range'

function load(): ShoppingRange {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'week' ? 'week' : 'all'
  } catch {
    return 'all'
  }
}

const [range, setRangeSignal] = createSignal<ShoppingRange>(load())
export { range as shoppingRange }

export function setShoppingRange(next: ShoppingRange) {
  setRangeSignal(next)
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // 覚えられなくても、開いている間は切り替わる
  }
}
