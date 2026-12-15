// 「戻る」で来たページへ戻れるか。router が履歴の項目ごとに付ける _depth を、このタブでアプリを開いたときの深さと比べる。
// 共有されたリンクを直接開いたときのように、アプリの中に前のページが無ければ戻らない
const KEY = 'app-entry-depth'
const depthNow = (): number => (window.history.state?._depth as number | undefined) ?? 0

let entryDepth = 0

export function rememberAppEntry() {
  let saved: number | null = null
  try {
    const raw = sessionStorage.getItem(KEY)
    saved = raw === null ? null : Number(raw)
  } catch {}
  entryDepth = saved === null || Number.isNaN(saved) ? depthNow() : Math.min(saved, depthNow())
  try {
    sessionStorage.setItem(KEY, String(entryDepth))
  } catch {}
}

export const canGoBack = () => depthNow() > entryDepth
