import { For, Show } from 'solid-js'
import { skyBand } from '~/lib/sky-band'
import { Masthead } from '../components/Masthead'
import { type PlacedFloorObject, type Rect, type RoomLayout, fraction } from './scene'
import { SKIES } from './sky'

export const assetsReady = (root: HTMLElement, budget: number) =>
  Promise.race([
    Promise.all([...root.querySelectorAll('img[data-room-asset]')].map((img) => (img as HTMLImageElement).decode())).then(
      () => true,
      () => false,
    ),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), budget)),
  ])

export const depthOf = (placed: PlacedFloorObject) => Math.round(placed.y + placed.h)

export const box = (r: Rect) => ({ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` })

export function RoomWalls(props: { room: RoomLayout }) {
  const sky = SKIES[skyBand(new Date().getHours())]
  return (
    <>
      <div class="tile-wall absolute -inset-x-[600px] -top-[600px]" style={{ height: `${props.room.wallY + 600}px` }} />
      <div
        class="wood-counter absolute -inset-x-[600px] h-[1600px] border-t-[3px] border-ink"
        style={{ top: `${props.room.wallY}px` }}
      />
      <div
        class="absolute"
        style={{
          left: `${props.room.sign.x}px`,
          top: `${props.room.sign.y}px`,
          transform: `translate(-50%, -50%) scale(${props.room.sign.scale})`,
        }}
      >
        <Masthead />
      </div>
      <For each={props.room.wall}>
        {(placed) => (
          <div class="absolute" style={box(placed)} data-room-object={placed.id}>
            <Show when={placed.object.sky}>
              {(rect) => <div class="absolute" style={{ ...fraction(rect(), placed.object.size), background: sky }} data-sky />}
            </Show>
            <img data-room-asset src={placed.object.src} alt="" draggable={false} class="absolute inset-0 size-full" />
          </div>
        )}
      </For>
    </>
  )
}

export function FloorShadow(props: { placed: PlacedFloorObject; unit: number }) {
  return (
    <div
      class="absolute rounded-[50%] bg-[radial-gradient(circle,rgb(42_29_21/0.45)_1px,transparent_1.4px)] bg-size-[4px_4px]"
      style={{
        'z-index': depthOf(props.placed),
        left: `${props.placed.x + props.placed.w * 0.06}px`,
        top: `${props.placed.y + props.placed.h - 5 * props.unit}px`,
        width: `${props.placed.w * 0.88}px`,
        height: `${9 * props.unit}px`,
      }}
    />
  )
}

export function TvScreen(props: { placed: PlacedFloorObject; beam: (el: HTMLDivElement) => void }) {
  const object = () => props.placed.object
  const lamp = () => {
    const l = object().lamp
    if (!l) return null
    const [w, h] = object().size
    return { left: `${((l.cx - l.r) / w) * 100}%`, top: `${((l.cy - l.r) / h) * 100}%`, width: `${((2 * l.r) / w) * 100}%` }
  }
  return (
    <>
      <div
        class="absolute overflow-hidden rounded-[16%/19%] bg-ink"
        style={fraction(object().entry!.rect, object().size)}
        data-tv-screen
      >
        <div class="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgb(255_255_255/0.04)_0_1px,transparent_1px_3px),radial-gradient(ellipse_at_center,rgb(90_110_100/0.35),transparent_75%)] shadow-[inset_0_0_6px_rgb(40_20_8/0.5)]" />
        <div
          ref={(el) => props.beam(el)}
          class="absolute inset-x-[4%] inset-y-0 bg-[radial-gradient(ellipse_at_center,#fffef6_35%,rgb(255_250_225/0.6)_60%,transparent_75%)] opacity-0"
        />
      </div>
      <Show when={lamp()}>
        {(style) => (
          <div
            class="absolute flex aspect-square items-center justify-center rounded-full border border-ink bg-accent"
            style={style()}
            data-tv-lamp
          >
            <svg viewBox="0 0 24 24" class="size-[78%]">
              <path d="M3 12 Q12 4 21 12 Q12 20 3 12Z" fill="var(--color-surface)" stroke="var(--color-ink)" stroke-width="2.2" />
              <path d="M3 12 Q12 4 21 12Z" fill="var(--color-ink)" />
              <circle cx="15" cy="14" r="2.6" fill="var(--color-ink)" />
            </svg>
          </div>
        )}
      </Show>
    </>
  )
}
