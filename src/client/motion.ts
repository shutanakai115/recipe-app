import { flush } from 'solid-js'

// 動きの共通部品。動かすのは transform と opacity だけ、長さは 0.15〜0.35 秒。
// 「視差効果を減らす」の端末と View Transitions の無いブラウザでは、動かさずにすぐ切り替える

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export const SPRING = 'cubic-bezier(.2, .9, .3, 1.2)'
export const EASE_OUT = 'cubic-bezier(.2, .8, .2, 1)'

// view-transition-name は先頭が数字だと使えないので、頭に文字を付ける
export const vtName = (prefix: string, id: string) => `${prefix}-${id.replace(/[^\w-]/g, '_')}`

// 画面の書き換えを View Transition で包む。update の中で signal を書けば、flush してから写真を撮り直す。
// 書き換えが非同期なら、update が返す Promise を待ってから新しい画面を撮る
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

// 画面の書き換えが DOM に届くのを待つ。届かなければ timeout で諦める(View Transition は数秒で打ち切られるため)
export async function waitFor<T>(find: () => T | null | undefined, timeout = 1500): Promise<T | null> {
  const start = performance.now()
  for (;;) {
    flush()
    const found = find()
    if (found) return found
    if (performance.now() - start > timeout) return null
    // View Transition の書き換え中は描画が止まり、requestAnimationFrame が来ないことがあるので timer で待つ
    await new Promise((resolve) => setTimeout(resolve, 16))
  }
}

export function animate(el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  if (reducedMotion()) return null
  return el.animate(keyframes, { fill: 'backwards', ...options })
}
