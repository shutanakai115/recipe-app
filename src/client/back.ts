import { appEntryDepth, canGoBack } from '~/lib/back'

const KEY = 'app-entry-depth'
// _depth is an undocumented field @solidjs/router writes into history.state
const depthNow = (): number => (window.history.state?._depth as number | undefined) ?? 0

let entryDepth = 0

export function rememberAppEntry() {
  let saved: number | null = null
  try {
    const raw = sessionStorage.getItem(KEY)
    saved = raw === null ? null : Number(raw)
  } catch {}
  entryDepth = appEntryDepth(saved, depthNow())
  try {
    sessionStorage.setItem(KEY, String(entryDepth))
  } catch {}
}

export const canGoBackInApp = () => canGoBack(depthNow(), entryDepth)
