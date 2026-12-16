import type { JSX } from '@solidjs/web'
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle } from '@ui-sdk/solid/drawer'
import { createSignal, onSettled } from 'solid-js'
import { Icon } from './Icon'

export function Sheet(props: { title: string; onClose: () => void; children: JSX.Element }) {
  const [open, setOpen] = createSignal(false)

  // A drawer that is open when it mounts skips its entrance animation.
  onSettled(() => {
    const frame = requestAnimationFrame(() => setOpen(true))
    return () => cancelAnimationFrame(frame)
  })

  return (
    <Drawer open={open()} onOpenChange={setOpen} onOpenChangeComplete={(isOpen) => isOpen || props.onClose()}>
      <DrawerBackdrop class="bg-stone-900/40" />
      {/* iOS keeps dvh at full height under the keyboard; the drawer sets --available-height to the room above it. */}
      <DrawerContent
        initialFocus="content"
        class="mx-auto flex max-h-[min(88dvh,calc(var(--available-height,100dvh)-env(safe-area-inset-top)))] w-full max-w-xl flex-col rounded-t-2xl bg-stone-50 outline-none"
      >
        <div class="mb-2 flex items-center justify-between gap-2 px-4 pt-2">
          <DrawerTitle class="min-w-0 truncate text-lg font-bold">{props.title}</DrawerTitle>
          <DrawerClose class="min-h-11 shrink-0 rounded-lg px-3 text-sm text-stone-500 active:bg-stone-100">
            閉じる
          </DrawerClose>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {props.children}
        </div>
      </DrawerContent>
    </Drawer>
  )
}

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
