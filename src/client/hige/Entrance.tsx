import { For, Show, createSignal, flush, onSettled } from 'solid-js'
import { type PhaseKind, phaseAt, programMove, totalMs } from '~/lib/room-moves'
import { reducedMotion } from '../motion'
import { FloorShadow, RoomWalls, TvScreen, assetsReady, box, depthOf } from '../room/Furniture'
import { dressPage } from '../room/page-frame'
import {
  type Camera,
  ROOM_CAMERA,
  type Rect,
  cameraTransform,
  ease,
  layoutRoom,
  onto,
  within,
  zoomBetween,
} from '../room/scene'
import { beamAt, crt, pageTransform, tvPage, tvShot } from '../room/tv-set'
import { Television } from './Television'

const LOADING_BUDGET = 3000
const PAGE_WIDTH = 576

function measureRoom() {
  const width = window.innerWidth
  const tabsWidth = Math.min(width, PAGE_WIDTH)
  return layoutRoom({
    width,
    height: window.innerHeight,
    tabBarHeight: 0,
    tabsWidth,
    tabCenters: [0.5, 1.5, 2.5, 3.5, 4.5].map((column) => (width - tabsWidth) / 2 + (tabsWidth / 5) * column),
  })
}

function shotAt(kind: PhaseKind, u: number, shot: Camera, near: Camera): { camera: Camera; open: number } {
  switch (kind) {
    case 'travel':
      return { camera: zoomBetween(ROOM_CAMERA, shot, ease(u)), open: 0 }
    case 'open':
      return { camera: shot, open: u }
    case 'grow':
      return { camera: zoomBetween(shot, near, ease(u)), open: 1 }
    default:
      return { camera: ROOM_CAMERA, open: 0 }
  }
}

export function Entrance(props: { onReady: () => void }) {
  const move = programMove(reducedMotion())
  const layout = measureRoom()
  const tv = layout.floor.find((o) => o.id === 'tv')!
  const [arrived, setArrived] = createSignal(move === null)
  let room: HTMLDivElement | undefined
  let page: HTMLDivElement | undefined
  let beam: HTMLDivElement | undefined
  let ended = false

  const arrive = () => {
    if (ended) return
    ended = true
    page!.removeAttribute('style')
    setArrived(true)
  }

  const enter = () => {
    const bounds = page!.getBoundingClientRect()
    const view: Rect = { x: bounds.left, y: bounds.top, w: bounds.width, h: bounds.height }
    const screen = tvPage(within(tv, tv.object.entry.rect), view.w / view.h)
    const shot = tvShot(tv, layout.area)
    const near = onto(screen, view)
    let start: number | null = null
    const tick = (now: number) => {
      if (ended) return
      start ??= now
      if (now - start >= totalMs(move!)) return arrive()
      const { index, progress } = phaseAt(move!, now - start)
      const { camera, open } = shotAt(move!.phases[index]!.kind, progress, shot, near)
      const { across, tall, glow } = beamAt(open)
      room!.style.transform = cameraTransform(camera)
      room!.style.visibility = 'visible'
      beam!.style.opacity = String(glow)
      beam!.style.transform = `scale(${across}, ${0.03 + 0.97 * tall})`
      dressPage(page!, view, pageTransform(camera, screen, view), crt(open, view))
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

  onSettled(() => {
    if (!move) return props.onReady()
    page!.style.visibility = 'hidden'
    void assetsReady(room!, LOADING_BUDGET).then((loaded) => {
      props.onReady()
      if (loaded) enter()
      else arrive()
    })
  })

  return (
    <div class="tile-wall relative h-dvh overflow-hidden">
      <Show when={!arrived()}>
        <div ref={(el) => (room = el)} aria-hidden="true" class="invisible absolute inset-0 origin-top-left">
          <RoomWalls room={layout} />
          <For each={layout.floor}>
            {(placed) => (
              <>
                <FloorShadow placed={placed} unit={layout.unit} />
                <div class="absolute" style={{ ...box(placed), 'z-index': depthOf(placed) }}>
                  <img data-room-asset src={placed.object.src} alt="" draggable={false} class="absolute inset-0 size-full" />
                  <Show when={placed.object.entry.surface === 'screen'}>
                    <TvScreen placed={placed} beam={(el) => (beam = el)} />
                  </Show>
                </div>
              </>
            )}
          </For>
        </div>
      </Show>
      <div ref={(el) => (page = el)} class="absolute inset-0 z-[10000] mx-auto max-w-xl origin-top-left">
        <Television playing={arrived()} />
      </div>
      <Show when={!arrived()}>
        <div
          class="absolute inset-0 z-[10001]"
          onClick={() => {
            arrive()
            flush()
          }}
          data-entrance
        />
      </Show>
    </div>
  )
}
