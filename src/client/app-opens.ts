import { client } from './api'

const sendOpen = () => {
  client.api.opens.$post().catch(() => {})
}

export function startAppOpens() {
  sendOpen()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sendOpen()
  })
  addEventListener('pageshow', (event) => {
    if (event.persisted) sendOpen()
  })
}
