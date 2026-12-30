import { gameTarget, leaveMessage, navMessage, readyMessage, tabFrom } from '~/lib/game-frame'

export function joinGame() {
  if (window.self === window.top) return
  const dev = import.meta.env.DEV
  const target = gameTarget(location.ancestorOrigins?.[0], dev)
  if (target === null) return

  let game: { origin: string; tab: number } | null = null
  addEventListener('message', (e) => {
    if (e.source !== window.parent) return
    const tab = tabFrom(e, dev)
    if (tab !== null) game = { origin: e.origin, tab }
  })
  addEventListener('pagehide', () => {
    if (game) window.parent.postMessage(leaveMessage(game.tab), game.origin)
  })
  window.parent.postMessage(readyMessage, target)
  window.parent.postMessage(navMessage(document.title, location.href), target)
}
