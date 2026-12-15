// iOS home-screen web apps keep cookies separate from Safari.
export type InstallGuide =
  | 'standalone'
  | 'ios-safari'
  | 'ios-other'
  | 'android'
  | 'other'

export function installGuide(
  userAgent: string,
  standalone: boolean,
  maxTouchPoints = 0,
): InstallGuide {
  if (standalone) return 'standalone'
  // iPadOS Safari sends a Macintosh user agent; only touch points tell it apart.
  const ios =
    /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
  if (ios) {
    // Other iOS browsers add CriOS/FxiOS/EdgiOS; in-app browsers omit Safari/.
    const safari = /Safari\//.test(userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|Line\/|Instagram|FBAN|FBAV/.test(userAgent)
    return safari ? 'ios-safari' : 'ios-other'
  }
  if (/Android/.test(userAgent)) return 'android'
  return 'other'
}
