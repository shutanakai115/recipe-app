import { revalidate } from '@solidjs/router'
import { createSignal } from 'solid-js'
import { type Mark, dropSent, parseQueue, queueMark } from '~/lib/shopping'
import { ApiError, call, client, errorMessage, getShopping, showNotice } from './api'

// 2人の画面は、画面に戻ったとき(タブやアプリに戻ったとき)と開き直したときに読み直すだけ。
// 買い物リストの印だけは端末に貯めてから送り、オフラインでも付けられる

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
    // 端末に残せなくても、開いている間は送れる
  }
}

// signal は flush まで前の値を返すので、判断には変数の方を使い、signal は画面に出すためだけに使う
let queue = load()
const [pendingMarks, setPendingMarks] = createSignal<Mark[]>(queue)
export { pendingMarks }

function setQueue(next: Mark[]) {
  queue = next
  save(next)
  setPendingMarks(next)
}

export function forgetMarks() {
  setQueue([])
}

let sending: Promise<void> | null = null

// 貯めた印をまとめて送る。オフラインなら何もしない(つながったときと画面に戻ったときにまた呼ぶ)
export function flushMarks(): Promise<void> {
  if (sending) return sending
  if (queue.length === 0 || !navigator.onLine) return Promise.resolve()
  const batch = queue
  sending = (async () => {
    let sent = false
    try {
      await call(client.api.shopping.marks.$post({ json: { marks: batch } }))
      // 新しいリストが届いてから印を外し、印が一瞬外れて見えないようにする
      revalidate(getShopping.key)
      await getShopping().catch(() => undefined)
      sent = true
    } catch (error) {
      // つながらなかった印は残す。サーバーが受け取れない印は、貯め続けても通らないので捨てる
      if (error instanceof ApiError && error.status === 0) return
      showNotice(errorMessage(error))
      sent = true
    } finally {
      if (sent) setQueue(dropSent(queue, batch))
      sending = null
    }
    // 送っている間に付けた印
    if (queue.length > 0) await flushMarks()
  })()
  return sending
}

export function markItem(itemId: string, checked: boolean) {
  setQueue(queueMark(queue, { itemId, checked, at: Date.now() }))
  void flushMarks()
}

let lastRefresh = 0

function refresh() {
  if (document.visibilityState !== 'visible') return
  // focus と visibilitychange は続けて来るので、2秒の間は1回にまとめる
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
