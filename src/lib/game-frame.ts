const GAME_ORIGINS = [
  /^https:\/\/(stg-)?uwai\.uwagoto\.com$/,
  /^https:\/\/[a-z0-9-]+-uwai\.uwagoto\.workers\.dev$/,
  /^https:\/\/studio\.uwagoto\.com$/,
  /^https:\/\/[a-z0-9-]+-studio\.uwagoto\.workers\.dev$/,
]
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/

export const isGameOrigin = (origin: string, dev: boolean) =>
  GAME_ORIGINS.some((game) => game.test(origin)) || (dev && LOCAL_ORIGIN.test(origin))

export const frameAncestors = (dev: boolean) =>
  [
    'frame-ancestors',
    'https://uwai.uwagoto.com',
    'https://stg-uwai.uwagoto.com',
    'https://studio.uwagoto.com',
    'https://*.uwagoto.workers.dev',
    ...(dev ? ['http://localhost:*', 'http://127.0.0.1:*'] : []),
  ].join(' ')

export const opensInFrame = (fetchDest: string | undefined) => fetchDest === undefined || fetchDest === 'iframe'

export function gameTarget(parentOrigin: string | undefined, dev: boolean): string | null {
  if (parentOrigin === undefined) return '*'
  return isGameOrigin(parentOrigin, dev) ? parentOrigin : null
}

export const readyMessage = { type: 'uwai:ready' } as const

export const navMessage = (title: string, url: string) => ({ type: 'frame:nav', canGoBack: false, title, url }) as const

export const leaveMessage = (tab: number) => ({ type: 'frame:leave', tab }) as const

export function tabFrom(message: { origin: string; data: unknown }, dev: boolean): number | null {
  if (!isGameOrigin(message.origin, dev)) return null
  const data = message.data as { type?: unknown; id?: unknown } | null | undefined
  return data?.type === 'frame:tab' && typeof data.id === 'number' ? data.id : null
}
