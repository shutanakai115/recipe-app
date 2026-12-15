import { createSignal } from 'solid-js'
import { registerSW } from 'virtual:pwa-register'
import { type InstallGuide, installGuide } from '~/lib/install'

// Chrome-only beforeinstallprompt event; not in TypeScript's DOM lib
export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export const [needRefresh, setNeedRefresh] = createSignal(false)
export const [online, setOnline] = createSignal(navigator.onLine)
export const [installPrompt, setInstallPrompt] = createSignal<InstallPromptEvent | null>(null)
export const [installed, setInstalled] = createSignal(false)

let updateServiceWorker: ((reload?: boolean) => Promise<void>) | undefined

// beforeinstallprompt fires once right after load
export function startPwa() {
  updateServiceWorker = registerSW({ onNeedRefresh: () => setNeedRefresh(true) })
  addEventListener('online', () => setOnline(true))
  addEventListener('offline', () => setOnline(false))
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    setInstallPrompt(event as InstallPromptEvent)
  })
  addEventListener('appinstalled', () => {
    setInstallPrompt(null)
    setInstalled(true)
  })
}

export const applyUpdate = () => updateServiceWorker?.(true)

export function currentInstallGuide(): InstallGuide {
  const standalone =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  return installGuide(navigator.userAgent, standalone, navigator.maxTouchPoints)
}
