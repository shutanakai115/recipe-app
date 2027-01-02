import type { JSX } from '@solidjs/web'
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle } from '@ui-sdk/solid/drawer'
import { createSignal, onSettled, untrack } from 'solid-js'
import { Icon } from './Icon'

export function Sheet(props: { title: string; onClose: () => void; inRoom?: boolean; focus?: string; children: JSX.Element }) {
  const inRoom = untrack(() => props.inRoom ?? false)
  const [open, setOpen] = createSignal(inRoom)

  // A drawer that is open when it mounts skips its entrance animation.
  onSettled(() => {
    if (inRoom) return
    const frame = requestAnimationFrame(() => setOpen(true))
    return () => cancelAnimationFrame(frame)
  })

  return (
    <Drawer
      open={open()}
      onOpenChange={(next) => (next || !inRoom ? setOpen(next) : props.onClose())}
      onOpenChangeComplete={(isOpen) => isOpen || props.onClose()}
    >
      <DrawerBackdrop class="bg-ink/45" />
      {/* iOS keeps dvh at full height under the keyboard; the drawer sets --available-height to the room above it. */}
      <DrawerContent
        initialFocus={props.focus ?? 'content'}
        class={[
          'mx-auto flex max-h-[min(88dvh,calc(var(--available-height,100dvh)-env(safe-area-inset-top)))] w-full max-w-xl flex-col overflow-hidden rounded-t-[22px] border-[2.5px] border-b-0 border-ink bg-surface text-ink outline-none',
          inRoom && 'h-[min(88dvh,calc(var(--available-height,100dvh)-env(safe-area-inset-top)))]',
        ]}
        data-room-sheet={inRoom ? '' : undefined}
      >
        <div aria-hidden="true" class="h-2 shrink-0 border-b-2 border-ink bg-accent" />
        <div aria-hidden="true" class="mx-auto mt-1.5 h-1.25 w-11 shrink-0 rounded-full bg-ink/35" />
        <div class="mb-2 flex items-center justify-between gap-2 pr-2 pl-4">
          <DrawerTitle class="min-w-0 truncate font-display text-lg leading-tight">{props.title}</DrawerTitle>
          <DrawerClose class="min-h-11 shrink-0 rounded-full px-3 text-sm font-black text-ink/65 active:bg-ink/10">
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
    'flex size-11 items-center justify-center rounded-full border-2 border-ink bg-surface text-ink active:brightness-95 disabled:opacity-35'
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
      <span class="min-w-14 text-center font-display text-lg tabular-nums" data-servings>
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
