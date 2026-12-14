// 招待をブラウザで開いたときに、ホーム画面への追加をどう案内するか。
// iPhone のホーム画面のアプリは Safari と Cookie が別なので、ログインはアプリの中で起こしたい
export type InstallGuide =
  // もうホーム画面のアプリの中。案内せずに招待を使う
  | 'standalone'
  // iOS の Safari。共有 → ホーム画面に追加
  | 'ios-safari'
  // iOS の Safari 以外(Chrome・アプリ内ブラウザなど)。ホーム画面に追加できるのは Safari だけ
  | 'ios-other'
  // Android。beforeinstallprompt が来ればボタン1つ、来なければブラウザのメニューから
  | 'android'
  // PC など。beforeinstallprompt が来たときだけ追加を勧める
  | 'other'

export function installGuide(
  userAgent: string,
  standalone: boolean,
  maxTouchPoints = 0,
): InstallGuide {
  if (standalone) return 'standalone'
  // iPadOS の Safari は Mac と同じ UA を名乗るので、タッチのある Macintosh も iOS とみなす
  const ios =
    /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
  if (ios) {
    // iOS の他のブラウザは CriOS・FxiOS・EdgiOS などを名乗り、アプリ内ブラウザは Safari/ を名乗らない
    const safari = /Safari\//.test(userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|Line\/|Instagram|FBAN|FBAV/.test(userAgent)
    return safari ? 'ios-safari' : 'ios-other'
  }
  if (/Android/.test(userAgent)) return 'android'
  return 'other'
}
