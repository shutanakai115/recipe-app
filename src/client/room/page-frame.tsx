import type { JSX } from '@solidjs/web'
import type { Rect } from './scene'

let frame: HTMLDivElement | undefined
let content: HTMLDivElement | undefined

export function PageFrame(props: { children: JSX.Element }) {
  return (
    <div ref={(el) => (frame = el)} data-page-frame>
      <div ref={(el) => (content = el)}>{props.children}</div>
    </div>
  )
}

export type PageLook = { visible: boolean; clip: Rect | null; filter: string | null; opacity: number }

export const HIDDEN: PageLook = { visible: false, clip: null, filter: null, opacity: 1 }
export const SHOWN: PageLook = { visible: true, clip: null, filter: null, opacity: 1 }

export function dressPage(el: HTMLElement, view: Rect, transform: string, look: PageLook) {
  el.style.transform = transform
  el.style.visibility = look.visible ? '' : 'hidden'
  el.style.opacity = look.opacity === 1 ? '' : String(look.opacity)
  el.style.filter = look.filter ?? ''
  const c = look.clip
  el.style.clipPath = c ? `inset(${c.y}px ${view.w - c.x - c.w}px ${view.h - c.y - c.h}px ${c.x}px)` : ''
}

export type StagedPage = {
  view: Rect
  scrolled: number
  place: (transform: string, look: PageLook) => void
  scrollBack: (remaining: number) => void
  measure: (selector: string) => Rect | null
  release: () => void
}

export function fadePage(opacity: number | null) {
  if (frame) frame.style.opacity = opacity === null ? '' : String(opacity)
}

export function stagePage(): StagedPage | null {
  const el = frame
  const inner = content
  if (!el || !inner) return null
  const shell = el.parentElement?.getBoundingClientRect()
  const view = { x: shell?.left ?? 0, y: 0, w: shell?.width ?? window.innerWidth, h: window.innerHeight }
  const scrolled = window.scrollY
  Object.assign(el.style, {
    position: 'fixed',
    left: `${view.x}px`,
    top: '0px',
    width: `${view.w}px`,
    height: `${view.h}px`,
    overflow: 'hidden',
    zIndex: '18',
    transformOrigin: '0 0',
    background: 'var(--color-canvas)',
  })
  inner.style.marginTop = `${-scrolled}px`
  return {
    view,
    scrolled,
    place: (transform, look) => dressPage(el, view, transform, look),
    scrollBack(remaining) {
      inner.style.marginTop = `${-scrolled * remaining}px`
    },
    measure(selector) {
      const target = el.querySelector(selector)
      if (!target) return null
      const f = el.getBoundingClientRect()
      const k = f.width / view.w
      const r = target.getBoundingClientRect()
      const shift = -Number.parseFloat(inner.style.marginTop || '0')
      return { x: (r.left - f.left) / k, y: (r.top - f.top) / k + shift, w: r.width / k, h: r.height / k }
    },
    release() {
      el.removeAttribute('style')
      inner.removeAttribute('style')
    },
  }
}
