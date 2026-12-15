// 料理のページの「戻る」の決まり。深さは router が履歴の項目ごとに付ける番号(_depth)

// このタブでアプリを開いた深さ。覚えている深さがあればそれを使い、今より深ければ今を入口にする
export function appEntryDepth(saved: number | null, now: number): number {
  return saved === null || Number.isNaN(saved) ? now : Math.min(saved, now)
}

// アプリの中に前のページがあれば、そこへ戻る。無ければ料理一覧へ
export const canGoBack = (now: number, entry: number) => now > entry
