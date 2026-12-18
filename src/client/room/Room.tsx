import { For, Show, createSignal, flush, onSettled } from 'solid-js'
import { type PhaseKind, type Surface, phaseAt, totalMs } from '~/lib/room-moves'
import { skyBand } from '~/lib/sky-band'
import { Masthead } from '../components/Masthead'
import { type RoomMotion, endRoomMotion, roomMotion } from './motion'
import { type PageLook, type StagedPage, fadePage, stagePage } from './page-frame'
import {
  type Area,
  type Camera,
  type PlacedFloorObject,
  ROOM_CAMERA,
  type Rect,
  type RoomLayout,
  type RoomTab,
  cameraTransform,
  ease,
  fitAspect,
  fraction,
  framing,
  inset,
  layoutRoom,
  mixRect,
  onto,
  span,
  travelVia,
  within,
  zoomBetween,
} from './scene'
import { SKIES } from './sky'

const READY_BUDGET = { launch: 300, move: 150 }

export function RoomStage() {
  return (
    <Show when={roomMotion()} keyed>
      {(motion) => <RoomOverlay motion={motion} />}
    </Show>
  )
}

function measureRoom(): RoomLayout | null {
  const items = [...document.querySelectorAll<HTMLElement>('[data-tab-bar] ul > li')]
  const nav = document.querySelector<HTMLElement>('[data-tab-bar]')
  const list = nav?.querySelector('ul')
  if (!nav || !list || items.length === 0) return null
  return layoutRoom({
    width: window.innerWidth,
    height: window.innerHeight,
    tabBarHeight: nav.getBoundingClientRect().height,
    tabsWidth: list.getBoundingClientRect().width,
    tabCenters: items.map((li) => {
      const r = li.getBoundingClientRect()
      return r.left + r.width / 2
    }),
  })
}

const ready = (root: HTMLElement, budget: number) =>
  Promise.race([
    Promise.all([...root.querySelectorAll('img[data-room-asset]')].map((img) => (img as HTMLImageElement).decode())).then(
      () => true,
      () => false,
    ),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), budget)),
  ])

type Side = {
  placed: PlacedFloorObject
  surface: Surface
  rect: Rect
  pin: Rect | null
  page: { surface: Rect | null; reveal: Rect | null; pin: Rect | null }
}
type Stage = { area: Area; view: Rect; full: Rect; aspect: number; scrolled: number }
type BookLook = { rect: Rect; angle: number }
type Look = { page: PageLook; book: BookLook | null; beam?: Beam; pin?: Rect | null }

const HIDDEN: PageLook = { visible: false, clip: null, filter: null, opacity: 1 }
const SHOWN: PageLook = { visible: true, clip: null, filter: null, opacity: 1 }

type SurfaceMotion = {
  pageRect: (side: Side, stage: Stage) => Rect
  shot: (side: Side, stage: Stage) => Camera
  look: (side: Side, stage: Stage, open: number, grow: number) => Look
}

const scaledInto = (target: Rect, local: Rect, stage: Stage): Rect => {
  const k = target.w / local.w
  return { x: target.x - local.x * k, y: target.y - local.y * k, w: stage.view.w * k, h: stage.view.h * k }
}

type Beam = { across: number; tall: number; glow: number }

const beamAt = (open: number): Beam => ({
  across: Math.max(0.03, span(open, 0, 0.3)),
  tall: ease(span(open, 0.3, 1)),
  glow: open > 0 && open < 1 ? 1 - ease(span(open, 0.3, 1)) : 0,
})

function crt(open: number, stage: Stage): PageLook {
  if (open <= 0) return HIDDEN
  if (open >= 1) return SHOWN
  const { w: vw, h: vh } = stage.view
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

const bookRect = (side: Side, stage: Stage): Rect => {
  const h = side.placed.h * 0.62
  return { x: side.placed.x + side.placed.w / 2, y: side.placed.y + side.placed.h / 2 - h / 2, w: h * stage.aspect, h }
}

const intoPage = (room: Rect, page: Rect, stage: Stage): Rect => {
  const k = stage.view.w / page.w
  return { x: (room.x - page.x) * k, y: (room.y - page.y) * k, w: room.w * k, h: room.h * k }
}

const memoCard = (side: Side, stage: Stage): Rect => {
  const card = side.page.surface ?? { x: 16, y: 80, w: stage.view.w - 32, h: stage.view.h }
  const top = Math.max(card.y, 0)
  return { x: card.x, y: top, w: card.w, h: Math.min(card.y + card.h, stage.view.h) - top }
}

const phoneImage = (side: Side, stage: Stage): Rect =>
  side.page.surface ?? { x: stage.view.w - 132, y: 22, w: 116, h: 150 }

const reach = (a: Rect, b: Rect) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.x + a.w - b.x - b.w), Math.abs(a.y + a.h - b.y - b.h))

const morph = (steps: Rect[], t: number): Rect | null => {
  if (t >= 1) return null
  const legs = steps.slice(1).map((to, i) => ({ from: steps[i]!, to, length: reach(steps[i]!, to) }))
  let left = ease(t) * legs.reduce((sum, leg) => sum + leg.length, 0)
  for (const leg of legs) {
    if (left < leg.length) return mixRect(leg.from, leg.to, left / leg.length)
    left -= leg.length
  }
  return steps.at(-1)!
}

const coverAngle = (shut: number) => (-180 / Math.PI) * Math.acos(1 - 2 * ease(shut))

const SURFACES: Record<Surface, SurfaceMotion> = {
  screen: {
    pageRect: (side, stage) => fitAspect(inset(side.rect, 0.04), stage.aspect),
    shot: (side, stage) => framing(side.placed, 0.86, stage.area),
    look: (_side, stage, open) => ({ page: crt(open, stage), book: null, beam: beamAt(open) }),
  },
  book: {
    pageRect: bookRect,
    shot: (side, stage) => {
      const book = bookRect(side, stage)
      return framing({ x: book.x - book.w, y: side.placed.y, w: book.w * 2, h: side.placed.h }, 0.92, stage.area)
    },
    look: (side, stage, open) => ({
      page: open >= 0.45 ? SHOWN : HIDDEN,
      book:
        open > 0
          ? {
              rect: mixRect(side.rect, bookRect(side, stage), ease(span(open, 0, 0.45))),
              angle: coverAngle(span(open, 0.45, 1)),
            }
          : null,
    }),
  },
  memo: {
    pageRect: (side, stage) => scaledInto(side.rect, memoCard(side, stage), stage),
    shot: (side, stage) => framing({ ...side.placed, h: side.placed.h * 0.4 }, 0.8, stage.area),
    look: (side, stage, open, grow) => {
      const card = memoCard(side, stage)
      const memo = { ...card, h: (side.rect.h * card.w) / side.rect.w }
      return {
        page: { visible: open > 0, clip: morph([memo, card, stage.full], grow), filter: null, opacity: open },
        book: null,
        pin:
          open > 0 && side.pin && side.page.pin
            ? mixRect(intoPage(side.pin, SURFACES.memo.pageRect(side, stage), stage), side.page.pin, ease(grow))
            : null,
      }
    },
  },
  phone: {
    pageRect: (side, stage) => scaledInto(side.rect, phoneImage(side, stage), stage),
    shot: (side, stage) => pageCamera(side, stage),
    look: (side, stage, _open, grow) => {
      const image = phoneImage(side, stage)
      const head = side.page.reveal ?? { x: 0, y: 0, w: stage.view.w, h: image.y + image.h + 24 }
      return { page: { ...SHOWN, clip: morph([image, head, stage.full], grow) }, book: null }
    },
  },
}

const pageRectOf = (side: Side, stage: Stage) => SURFACES[side.surface].pageRect(side, stage)
const shotOf = (side: Side, stage: Stage) => SURFACES[side.surface].shot(side, stage)
const pageCamera = (side: Side, stage: Stage) => onto(pageRectOf(side, stage), stage.view)

const pageTransform = (camera: Camera, rect: Rect, view: Rect) =>
  `translate(${camera.x + camera.scale * rect.x - view.x}px, ${camera.y + camera.scale * rect.y - view.y}px) scale(${
    (camera.scale * rect.w) / view.w
  })`

type Frame = { camera: Camera; side: Side | null; open: number; grow: number; scrolled: number }

const lift = (rect: Rect | null, by: number) => rect && { ...rect, y: rect.y - by }

const scrolledBy = (side: Side, by: number): Side =>
    by === 0
    ? side
    : {
        ...side,
        page: { surface: lift(side.page.surface, by), reveal: lift(side.page.reveal, by), pin: lift(side.page.pin, by) },
      }

const REWIND_MS = 160

function frameAt(kind: PhaseKind, u: number, ms: number, from: Side | null, to: Side, stage: Stage): Frame {
  const t = ease(u)
  const still = { open: 1, grow: 1, scrolled: 0 }
  switch (kind) {
    case 'shrink': {
      const back = stage.scrolled > 0 ? Math.min(0.45, REWIND_MS / ms) : 0
      const scrolled = back ? 1 - ease(span(u, 0, back)) : 0
      const v = span(u, back, 1)
      const side = scrolledBy(from!, stage.scrolled * scrolled)
      return {
        camera: zoomBetween(pageCamera(side, stage), shotOf(side, stage), ease(v)),
        side,
        ...still,
        grow: 1 - v,
        scrolled,
      }
    }
    case 'close':
      return { camera: shotOf(from!, stage), side: from, ...still, open: 1 - u, grow: 0 }
    case 'travel':
      return {
        camera: from
          ? travelVia(shotOf(from, stage), shotOf(to, stage), ROOM_CAMERA, t, stage.area)
          : zoomBetween(ROOM_CAMERA, shotOf(to, stage), t),
        side: null,
        ...still,
      }
    case 'open':
      return { camera: shotOf(to, stage), side: to, ...still, open: u, grow: 0 }
    case 'grow':
      return { camera: zoomBetween(shotOf(to, stage), pageCamera(to, stage), t), side: to, ...still, grow: u }
    default:
      return { camera: ROOM_CAMERA, side: null, ...still }
  }
}

type Parts = {
  back?: HTMLDivElement
  front?: HTMLDivElement
  book?: HTMLDivElement
  cover?: HTMLDivElement
  slot?: HTMLDivElement
  beam?: HTMLDivElement
  pin?: HTMLDivElement
  patch?: HTMLDivElement
}

function RoomOverlay(props: { motion: RoomMotion }) {
  const motion = props.motion
  const fading = motion.move.phases[0]?.kind === 'fade-out'
  const [layout, setLayout] = createSignal<RoomLayout | null>(null)
  const parts: Parts = {}
  let root: HTMLDivElement | undefined
  let frame = 0
  let ended = false
  let turned = false
  let page: StagedPage | null = null
  if (motion.kind === 'launch') fadePage(0)

  const finish = (arrive: boolean) => {
    if (ended) return
    ended = true
    cancelAnimationFrame(frame)
    if (root) root.style.display = 'none'
    if (parts.front) parts.front.style.display = 'none'
    if (arrive && motion.kind === 'move') motion.go()
    page?.release()
    fadePage(null)
    endRoomMotion()
  }

  const turn = () => {
    if (turned) return
    turned = true
    if (motion.kind === 'move') motion.go()
    flush()
  }

  const measurePage = (): Side['page'] => ({
    surface: page?.measure('[data-room-surface]') ?? null,
    reveal: page?.measure('[data-room-reveal]') ?? null,
    pin: page?.measure('[data-room-pin]') ?? null,
  })

  const sideOf = (room: RoomLayout, tab: RoomTab | null): Side | null => {
    const placed = room.floor.find((o) => o.object.tab === tab)
    const entry = placed?.object.entry
    if (!placed || !entry) return null
    return {
      placed,
      surface: entry.surface,
      rect: within(placed, entry.rect),
      pin: entry.pin ? within(placed, entry.pin.rect) : null,
      page: { surface: null, reveal: null, pin: null },
    }
  }

  const paint = (look: Frame, stage: Stage) => {
    const transform = cameraTransform(look.camera)
    for (const layer of [parts.back, parts.front]) if (layer) layer.style.transform = transform
    const shown = look.side ? SURFACES[look.side.surface].look(look.side, stage, look.open, look.grow) : null
    page?.place(
      look.side ? pageTransform(look.camera, pageRectOf(look.side, stage), stage.view) : '',
      shown?.page ?? HIDDEN,
    )
    page?.scrollBack(look.scrolled)
    if (parts.pin) {
      const pin = shown?.pin
      const base = look.side?.page.pin
      parts.pin.style.display = pin ? '' : 'none'
      if (parts.patch) parts.patch.style.display = pin ? '' : 'none'
      if (pin && base && look.side) {
        const rect = pageRectOf(look.side, stage)
        const k = (look.camera.scale * rect.w) / stage.view.w
        Object.assign(parts.pin.style, {
          width: `${base.w}px`,
          height: `${base.h}px`,
          transform: `translate(${look.camera.x + look.camera.scale * rect.x + k * pin.x}px, ${
            look.camera.y + look.camera.scale * rect.y + k * pin.y
          }px) scale(${(k * pin.w) / base.w})`,
        })
      }
    }
    const beam = shown?.beam
    if (parts.beam) {
      parts.beam.style.opacity = String(beam?.glow ?? 0)
      parts.beam.style.transform = beam ? `scale(${beam.across}, ${0.03 + 0.97 * beam.tall})` : ''
    }
    const book = shown?.book
    if (parts.book && parts.cover && parts.slot) {
      parts.book.style.display = book ? '' : 'none'
      parts.slot.style.display = book ? '' : 'none'
      if (book) {
        Object.assign(parts.book.style, {
          left: `${book.rect.x}px`,
          top: `${book.rect.y}px`,
          width: `${book.rect.w}px`,
          height: `${book.rect.h}px`,
          perspective: `${book.rect.w * 4}px`,
        })
        parts.cover.style.transform = `rotateY(${book.angle}deg)`
      }
    }
  }

  const play = (draw: (kind: PhaseKind, progress: number, ms: number) => void, afterTurn: () => void) => {
    const total = totalMs(motion.move)
    const turnAt = motion.move.turnAt
    let start: number | null = null
    const tick = (now: number) => {
      if (ended) return
      start ??= now
      const elapsed = now - start
      const { index, progress } = phaseAt(motion.move, elapsed)
      if (turnAt !== null && index >= turnAt) {
        turn()
        afterTurn()
      }
      const phase = motion.move.phases[index]!
      draw(phase.kind, progress, phase.ms)
      if (elapsed >= total) return finish(true)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }

  const start = async () => {
    if (fading) return play((kind, u) => fadePage(kind === 'fade-out' ? 1 - u : u), () => undefined)
    const room = measureRoom()
    page = stagePage()
    if (!room || !page || !root || !parts.back) return finish(true)
    setLayout(room)
    flush()
    const from = sideOf(room, motion.from)
    const to = sideOf(room, motion.to)
    if (!to || (motion.kind === 'move' && !from)) return finish(true)
    if (from) from.page = measurePage()
    const { view } = page
    const stage: Stage = {
      area: room.area,
      view,
      full: { x: 0, y: 0, w: view.w, h: view.h },
      aspect: view.w / view.h,
      scrolled: page.scrolled,
    }
    const first = motion.move.phases[0]!
    paint(frameAt(first.kind, 0, first.ms, from, to, stage), stage)
    if (!(await ready(root, READY_BUDGET[motion.kind]))) return finish(true)
    if (ended) return
    parts.back.style.visibility = 'visible'
    play(
      (kind, u, ms) => paint(frameAt(kind, u, ms, from, to, stage), stage),
      () => {
        if (!to.page.surface) to.page = measurePage()
      },
    )
  }

  onSettled(() => {
    const raf = requestAnimationFrame(() => void start())
    const abort = () => finish(false)
    window.addEventListener('popstate', abort)
    return () => {
      window.removeEventListener('popstate', abort)
      cancelAnimationFrame(raf)
      if (!ended) {
        ended = true
        cancelAnimationFrame(frame)
        page?.release()
        fadePage(null)
      }
    }
  })

  return (
    <>
      <Show when={!fading}>
        <div
          ref={(el) => (root = el)}
          aria-hidden="true"
          class="fixed inset-0 z-[17] overflow-hidden bg-wall"
          data-room={motion.kind}
        >
          <div ref={(el) => (parts.back = el)} class="invisible absolute inset-0 origin-top-left">
            <Show when={layout()}>{(room) => <RoomScene room={room()} parts={parts} />}</Show>
          </div>
        </div>
        <div aria-hidden="true" class="pointer-events-none fixed inset-0 z-[19] overflow-hidden">
          <div ref={(el) => (parts.front = el)} class="absolute inset-0 origin-top-left">
            <Book parts={parts} />
          </div>
          <div
            ref={(el) => (parts.pin = el)}
            class="absolute top-0 left-0 origin-top-left rounded-full border-[2.5px] border-ink bg-accent"
            style={{ display: 'none' }}
            data-room-magnet
          />
        </div>
      </Show>
      <div class="fixed inset-0 z-[25]" onPointerDown={() => finish(true)} data-room-skip />
    </>
  )
}

function Book(props: { parts: Parts }) {
  return (
    <div ref={(el) => (props.parts.book = el)} class="absolute" style={{ display: 'none' }} data-room-book>
      <div
        ref={(el) => (props.parts.cover = el)}
        class="absolute inset-0 origin-left [transform-style:preserve-3d]"
      >
        <div class="absolute inset-0 rounded-[4%] border-[1.5px] border-ink bg-accent [backface-visibility:hidden]">
          <div class="absolute inset-x-[16%] top-[18%] h-[12%] rounded-[2px] border border-ink bg-surface" />
          <div class="absolute inset-x-[16%] bottom-[12%] h-[3%] bg-ink/60" />
        </div>
        <div class="absolute inset-0 rounded-[4%] border-[1.5px] border-ink bg-canvas [backface-visibility:hidden] [transform:rotateY(180deg)]" />
      </div>
    </div>
  )
}

function RoomScene(props: { room: RoomLayout; parts: Parts }) {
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
      <For each={props.room.floor}>
        {(placed) => (
          <>
            <div
              class="absolute rounded-[50%] bg-[radial-gradient(circle,rgb(42_29_21/0.45)_1px,transparent_1.4px)] bg-size-[4px_4px]"
              style={{
                left: `${placed.x + placed.w * 0.06}px`,
                top: `${placed.y + placed.h - 5 * props.room.unit}px`,
                width: `${placed.w * 0.88}px`,
                height: `${9 * props.room.unit}px`,
              }}
            />
            <div class="absolute" style={box(placed)} data-room-object={placed.id}>
              <img data-room-asset src={placed.object.src} alt="" draggable={false} class="absolute inset-0 size-full" />
              <Show when={placed.object.entry?.surface === 'screen'}>
                <TvScreen placed={placed} parts={props.parts} />
              </Show>
              <Show when={placed.object.entry?.pin}>
                {(pin) => (
                  <div
                    ref={(el) => (props.parts.patch = el)}
                    class="absolute scale-[1.04] overflow-hidden rounded-full"
                    style={{ ...fraction(pin().rect, placed.object.size), background: pin().behind, display: 'none' }}
                  >
                    <div
                      class="absolute inset-x-0 bg-ink"
                      style={{
                        top: `${((pin().edge.y - pin().rect.y) / pin().rect.h) * 100}%`,
                        height: `${(pin().edge.h / pin().rect.h) * 100}%`,
                      }}
                    />
                  </div>
                )}
              </Show>
              <Show when={placed.object.entry?.surface === 'book' && placed.object.entry}>
                {(entry) => (
                  <div
                    ref={(el) => (props.parts.slot = el)}
                    class="absolute bg-ink"
                    style={{ ...fraction(entry().rect, placed.object.size), display: 'none' }}
                  />
                )}
              </Show>
            </div>
          </>
        )}
      </For>
    </>
  )
}

const box = (r: Rect) => ({ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` })

function TvScreen(props: { placed: PlacedFloorObject; parts: Parts }) {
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
          ref={(el) => (props.parts.beam = el)}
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
