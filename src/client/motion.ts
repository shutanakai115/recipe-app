import { flush } from 'solid-js'

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export const SPRING = 'cubic-bezier(.2, .9, .3, 1.2)'
export const EASE_OUT = 'cubic-bezier(.2, .8, .2, 1)'

// view-transition-name must be a CSS ident, which cannot start with a digit
export const vtName = (prefix: string, id: string) => `${prefix}-${id.replace(/[^\w-]/g, '_')}`

export async function withViewTransition(update: () => void | Promise<void>): Promise<void> {
  if (!document.startViewTransition || reducedMotion()) {
    await update()
    flush()
    return
  }
  const transition = document.startViewTransition(async () => {
    await update()
    flush()
  })
  await transition.finished.catch(() => undefined)
}

// Browsers abort a View Transition whose update takes more than a few seconds
export async function waitFor<T>(find: () => T | null | undefined, timeout = 1500): Promise<T | null> {
  const start = performance.now()
  for (;;) {
    flush()
    const found = find()
    if (found) return found
    if (performance.now() - start > timeout) return null
    // requestAnimationFrame may not fire while a View Transition holds rendering
    await new Promise((resolve) => setTimeout(resolve, 16))
  }
}

export function animate(el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  if (reducedMotion()) return null
  return el.animate(keyframes, { fill: 'backwards', ...options })
}
