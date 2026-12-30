import { HIDDEN, type PageLook, SHOWN } from './page-frame'
import { type Area, type Camera, type Rect, ease, fitAspect, framing, inset, span } from './scene'

export const tvPage = (screen: Rect, aspect: number) => fitAspect(inset(screen, 0.04), aspect)
export const tvShot = (tv: Rect, area: Area) => framing(tv, 0.86, area)

export type Beam = { across: number; tall: number; glow: number }

export const beamAt = (open: number): Beam => ({
  across: Math.max(0.03, span(open, 0, 0.3)),
  tall: ease(span(open, 0.3, 1)),
  glow: open > 0 && open < 1 ? 1 - ease(span(open, 0.3, 1)) : 0,
})

export function crt(open: number, view: Rect): PageLook {
  if (open <= 0) return HIDDEN
  if (open >= 1) return SHOWN
  const { w: vw, h: vh } = view
  const { across, tall } = beamAt(open)
  const line = vh * 0.012
  const w = vw * across
  const h = line + (vh - line) * tall
  return {
    visible: true,
    clip: { x: (vw - w) / 2, y: (vh - h) / 2, w, h },
    filter: `brightness(${1 + 3 * (1 - tall)}) saturate(${0.3 + 0.7 * tall})`,
    opacity: 1,
  }
}

export const pageTransform = (camera: Camera, rect: Rect, view: Rect) =>
  `translate(${camera.x + camera.scale * rect.x - view.x}px, ${camera.y + camera.scale * rect.y - view.y}px) scale(${
    (camera.scale * rect.w) / view.w
  })`
