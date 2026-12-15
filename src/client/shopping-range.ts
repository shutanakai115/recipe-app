import { createSignal } from 'solid-js'
import type { ShoppingRange } from '~/lib/shopping'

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
  }
}
