import { type JSX, Portal } from '@solidjs/web'
import { onSettled } from 'solid-js'
import { Icon } from './Icon'

// 下から出るシート。背景か「閉じる」か Escape で閉じる。panel はシートの本体(共有要素の動きに使う)。
// カードの中から開いても上に重なるよう、body の直下に出す(view-transition-name の付いたカードは重なりの層を作るため)
export function Sheet(props: {
  title: string
  onClose: () => void
  panelRef?: (el: HTMLDivElement) => void
  children: JSX.Element
}) {
  let panel: HTMLDivElement | undefined

  onSettled(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose()
    addEventListener('keydown', onKey)
    panel?.focus()
    return () => removeEventListener('keydown', onKey)
  })

  return (
    <Portal>
      <div class="fixed inset-0 z-40 flex items-end justify-center">
        <button
          type="button"
          aria-label="閉じる"
          class="absolute inset-0 bg-stone-900/40"
          onClick={() => props.onClose()}
        />
        <div
          ref={(el) => {
            panel = el
            props.panelRef?.(el)
          }}
          role="dialog"
          aria-modal="true"
          aria-label={props.title}
          tabindex="-1"
          class="relative max-h-[88dvh] w-full max-w-xl overflow-y-auto overflow-x-hidden rounded-t-2xl bg-stone-50 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 outline-none"
        >
          <div class="mb-2 flex items-center justify-between gap-2">
            <h2 class="min-w-0 truncate text-lg font-bold">{props.title}</h2>
            <button
              type="button"
              class="min-h-11 shrink-0 rounded-lg px-3 text-sm text-stone-500 active:bg-stone-100"
              onClick={() => props.onClose()}
            >
              閉じる
            </button>
          </div>
          {props.children}
        </div>
      </div>
    </Portal>
  )
}

// 人数を減らす・増やすボタン。押せる所は 44px
export function ServingsStepper(props: {
  value: number
  onChange: (value: number) => void
  label?: string
  max?: number
}) {
  const button =
    'flex size-11 items-center justify-center rounded-full border border-stone-300 bg-white text-xl text-stone-700 active:bg-stone-100 disabled:opacity-40'
  return (
    <div class="flex items-center gap-2" role="group" aria-label={props.label ?? '人数'}>
      <button
        type="button"
        aria-label="1人へらす"
        class={button}
        disabled={props.value <= 1}
        onClick={() => props.onChange(props.value - 1)}
      >
        <Icon name="minus" class="size-5" />
      </button>
      <span class="min-w-14 text-center font-semibold tabular-nums" data-servings>
        {props.value}人分
      </span>
      <button
        type="button"
        aria-label="1人ふやす"
        class={button}
        disabled={props.value >= (props.max ?? 20)}
        onClick={() => props.onChange(props.value + 1)}
      >
        <Icon name="plus" class="size-5" />
      </button>
    </div>
  )
}
