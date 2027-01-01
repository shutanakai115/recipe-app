import { revalidate } from '@solidjs/router'
import { createSignal } from 'solid-js'
import { MARKS_PER_REQUEST, type Mark, type MarkState, dropSent, parseQueue, queueMark } from '~/lib/shopping'
import { ApiError, call, client, errorMessage, getShopping, showNotice } from './api'

const STORAGE_KEY = 'jisui-shopping-marks'

function load(): Mark[] {
  try {
    return parseQueue(localStorage.getItem(STORAGE_KEY))
  } catch {
    return []
  }
}

function save(marks: Mark[]) {
  try {
    if (marks.length > 0) localStorage.setItem(STORAGE_KEY, JSON.stringify(marks))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
  }
}

// Solid 2 signals return the previous value until flush
let queue = load()
const [pendingMarks, setPendingMarks] = createSignal<Mark[]>(queue)
export { pendingMarks }

function setQueue(next: Mark[]) {
  queue = next
  save(next)
  setPendingMarks(next)
}

export const hasUnsentMarks = () => queue.length > 0

export function forgetMarks() {
  setQueue([])
}

let sending: Promise<void> | null = null

export function flushMarks(): Promise<void> {
  if (sending) return sending
  if (queue.length === 0 || !navigator.onLine) return Promise.resolve()
  const batch = queue.slice(0, MARKS_PER_REQUEST)
  sending = (async () => {
    let sent = false
    try {
      await call(client.api.shopping.marks.$post({ json: { marks: batch } }))
      revalidate(getShopping.key)
      await getShopping().catch(() => undefined)
      sent = true
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) return
      showNotice(errorMessage(error))
      sent = true
    } finally {
      if (sent) setQueue(dropSent(queue, batch))
      sending = null
    }
    if (queue.length > 0) await flushMarks()
  })()
  return sending
}

export function markRow(markIds: string[], state: MarkState) {
  const at = Date.now()
  setQueue(markIds.reduce((next, id) => queueMark(next, { id, state, at }), queue))
  void flushMarks()
}

let lastRefresh = 0

function refresh() {
  if (document.visibilityState !== 'visible') return
  // focus and visibilitychange fire back to back when returning to the app
  const now = Date.now()
  if (now - lastRefresh < 2000) return
  lastRefresh = now
  void flushMarks()
  revalidate()
}

export function startSync() {
  addEventListener('online', () => void flushMarks())
  document.addEventListener('visibilitychange', refresh)
  addEventListener('focus', refresh)
  void flushMarks()
}
