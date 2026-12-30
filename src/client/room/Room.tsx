import { revalidate, useLocation, useNavigate } from '@solidjs/router'
import { For, Show, createSignal, flush, onSettled } from 'solid-js'
import { residentForm, sightOf } from '~/lib/chef-scenes'
import { spriteOf } from '~/lib/chef-show'
import { type PhaseKind, type RoomMove, type Surface, enterMove, phaseAt, pullMove, totalMs } from '~/lib/room-moves'
import { skyBand } from '~/lib/sky-band'
import type { ChefView, SceneView } from '~/worker/chef'
import { call, client, getChef } from '../api'
import { Masthead } from '../components/Masthead'
import { dayToPlace } from '../components/TabBar'
import { reducedMotion } from '../motion'
import { type RoomMotion, closePlacing, endRoomMotion, openPlacing, pickFromRoom, roomMotion, waitForPick } from './motion'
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
  counterSpots,
  ease,
  fitAspect,
  fraction,
  framing,
  inset,
  layoutRoom,
  mixRect,
  onto,
  span,
  stopOf,
  travelVia,
  within,
  zoomBetween,
} from './scene'
import { SKIES } from './sky'
import { type ChefCue, type ChefShow, ChefActor, type Resident } from './Chef'
import { ChefPagesSheet } from './ChefPages'
import { NamingSheet, QUIET, RestingBundle, type SceneCue, SceneHud, SceneStage, WallPhotos } from './Scenes'

const READY_BUDGET = { launch: 300, move: 150, visit: 150, rest: 300 }
const SHEET_DIM = 0.45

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
type Stage = { area: Area; view: Rect; full: Rect; aspect: number; scrolled: number; sheet: Rect; restore: boolean }
type BookLook = { rect: Rect; angle: number }
type CardLook = { rect: Rect; sheet: number }
type Look = { page: PageLook; book: BookLook | null; beam?: Beam; pin?: Rect | null; card?: CardLook | null }

const HIDDEN: PageLook = { visible: false, clip: null, filter: null, opacity: 1 }
const SHOWN: PageLook = { visible: true, clip: null, filter: null, opacity: 1 }

type SurfaceMotion = {
  pageRect: (side: Side, stage: Stage) => Rect
  shot: (side: Side, stage: Stage) => Camera
  near?: (side: Side, stage: Stage) => Camera
  look: (side: Side, stage: Stage, open: number, grow: number, camera: Camera) => Look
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

const onScreen = (c: Camera, r: Rect): Rect => ({ x: c.x + c.scale * r.x, y: c.y + c.scale * r.y, w: c.scale * r.w, h: c.scale * r.h })

const BOARD_CARD = 0.14

const liftCard = (card: Rect, by: number): Rect => {
  const k = 1 + 0.12 * by
  return { x: card.x - (card.w * (k - 1)) / 2, y: card.y - card.h * (k - 1) - card.h * 0.3 * by, w: card.w * k, h: card.h * k }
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
  board: {
    pageRect: (side) => side.rect,
    shot: (side, stage) =>
      framing({ x: side.placed.x, y: side.placed.y + side.placed.h * 0.2, w: side.placed.w, h: side.placed.h * 0.45 }, 0.9, stage.area),
    near: (side, stage) => shotOf(side, stage),
    look: (side, stage, open, grow, camera) => ({
      page: HIDDEN,
      book: null,
      card:
        open > 0
          ? {
              rect: mixRect(liftCard(onScreen(camera, inset(side.rect, BOARD_CARD)), ease(open)), stage.sheet, ease(grow)),
              sheet: ease(grow),
            }
          : null,
    }),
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
const nearOf = (side: Side, stage: Stage) => (SURFACES[side.surface].near ?? pageCamera)(side, stage)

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

function frameAt(kind: PhaseKind, u: number, ms: number, from: Side | null, to: Side | null, stage: Stage): Frame {
  const t = ease(u)
  const still = { open: 1, grow: 1, scrolled: 0 }
  switch (kind) {
    case 'shrink': {
      const back = stage.scrolled > 0 && from!.surface !== 'board' ? Math.min(0.45, REWIND_MS / ms) : 0
      const scrolled = back ? 1 - ease(span(u, 0, back)) : 0
      const v = span(u, back, 1)
      const side = scrolledBy(from!, stage.scrolled * scrolled)
      return {
        camera: zoomBetween(nearOf(side, stage), shotOf(side, stage), ease(v)),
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
        camera:
          from && to
            ? travelVia(shotOf(from, stage), shotOf(to, stage), ROOM_CAMERA, t, stage.area)
            : from
              ? zoomBetween(shotOf(from, stage), ROOM_CAMERA, t)
              : zoomBetween(ROOM_CAMERA, shotOf(to!, stage), t),
        side: null,
        ...still,
      }
    case 'open':
      return { camera: shotOf(to!, stage), side: to, ...still, open: u, grow: 0 }
    case 'grow': {
      const ahead = stage.restore && stage.scrolled > 0 ? Math.min(0.45, REWIND_MS / ms) : 0
      const scrolled = ahead ? ease(span(u, 1 - ahead, 1)) : 0
      const v = span(u, 0, 1 - ahead)
      const side = scrolledBy(to!, stage.scrolled * scrolled)
      return { camera: zoomBetween(shotOf(side, stage), nearOf(side, stage), ease(v)), side, ...still, grow: v, scrolled }
    }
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
  dim?: HTMLDivElement
  card?: HTMLDivElement
  stripe?: HTMLDivElement
  boardCard?: HTMLDivElement
  sheet?: HTMLDivElement
}

const SHEET_RADIUS = 22
const SHEET_STRIPE = 8

const SHOW_ZOOM = { in: 700, out: 600, fill: 0.95 }

function showFocus(room: RoomLayout): Rect {
  const counter = room.floor.find((o) => o.id === 'counter')!
  const u = room.unit
  const top = counter.y - 30 * u
  const bottom = counter.y + counter.h + 34 * u
  return { x: counter.x - counter.w * 0.2, y: top, w: counter.w * 1.4, h: bottom - top }
}

const ROOM_FRAME: Frame = { camera: ROOM_CAMERA, side: null, open: 1, grow: 1, scrolled: 0 }

function RoomOverlay(props: { motion: RoomMotion }) {
  const motion = props.motion
  const navigate = useNavigate()
  const location = useLocation()
  const fading = motion.kind === 'move' && motion.move.phases[0]?.kind === 'fade-out'
  const [layout, setLayout] = createSignal<RoomLayout | null>(null)
  const [staying, setStaying] = createSignal(false)
  const [resting, setResting] = createSignal(false)
  const [cue, setCue] = createSignal<ChefCue | null>(null)
  const [scene, setScene] = createSignal<SceneCue | null>(null)
  const [hud, setHud] = createSignal(QUIET)
  const [resident, setResident] = createSignal<Resident | null>(null)
  const [bundled, setBundled] = createSignal(false)
  const [wall, setWall] = createSignal<ChefView['wall']>([])
  const [fresh, setFresh] = createSignal<string | null>(null)
  const [reading, setReading] = createSignal<{ chefId: string | null } | null>(null)
  let closeReading: (() => void) | null = null
  let chefName = ''
  const parts: Parts = {}
  let root: HTMLDivElement | undefined
  let frame = 0
  let ended = false
  let skipping = false
  let skippingShow = false
  let arrived = false
  let restoreScroll: number | null = null
  let page: StagedPage | null = null
  if (motion.kind === 'launch') fadePage(0)

  const finish = (arrive: boolean) => {
    if (ended) return
    ended = true
    cancelAnimationFrame(frame)
    if (root) root.style.display = 'none'
    if (parts.front) parts.front.style.display = 'none'
    if (arrive && motion.kind === 'move') motion.go()
    if (motion.kind === 'visit' && !arrived && arrive) void openPlacing(motion.day, false)
    if (arrived && !arrive) closePlacing()
    page?.release()
    if (restoreScroll !== null) window.scrollTo({ top: restoreScroll, behavior: 'instant' })
    fadePage(null)
    endRoomMotion()
  }

  const measurePage = (): Side['page'] => ({
    surface: page?.measure('[data-room-surface]') ?? null,
    reveal: page?.measure('[data-room-reveal]') ?? null,
    pin: page?.measure('[data-room-pin]') ?? null,
  })

  const sideOf = (room: RoomLayout, tab: RoomTab | null): Side | null => {
    const placed = room.floor.find((o) => o.object.tab === tab)
    if (!placed) return null
    const entry = placed.object.entry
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
    const shown = look.side ? SURFACES[look.side.surface].look(look.side, stage, look.open, look.grow, look.camera) : null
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
    paintCard(shown?.card ?? null)
  }

  const paintCard = (card: CardLook | null) => {
    if (!parts.card || !parts.dim || !parts.stripe) return
    parts.card.style.display = card ? '' : 'none'
    if (parts.boardCard) parts.boardCard.style.visibility = card ? 'hidden' : ''
    parts.dim.style.opacity = String(SHEET_DIM * (card?.sheet ?? 0))
    if (!card) return
    const corner = 4 + (SHEET_RADIUS - 4) * card.sheet
    Object.assign(parts.card.style, {
      left: `${card.rect.x}px`,
      top: `${card.rect.y}px`,
      width: `${card.rect.w}px`,
      height: `${card.rect.h}px`,
      borderRadius: `${corner}px ${corner}px ${4 * (1 - card.sheet)}px ${4 * (1 - card.sheet)}px`,
    })
    parts.stripe.style.height = `${3 + (SHEET_STRIPE - 3) * card.sheet}px`
  }

  const run = (
    move: RoomMove,
    draw: (kind: PhaseKind, progress: number, ms: number) => void,
    go: () => void,
    afterTurn: () => void,
  ) =>
    new Promise<void>((resolve) => {
      const total = totalMs(move)
      let start: number | null = null
      let turned = false
      const tick = (now: number) => {
        if (ended) return resolve()
        start ??= now
        const elapsed = skipping ? total : now - start
        const { index, progress } = phaseAt(move, elapsed)
        if (move.turnAt !== null && index >= move.turnAt) {
          if (!turned) {
            turned = true
            go()
            flush()
          }
          afterTurn()
        }
        const phase = move.phases[index]!
        draw(phase.kind, progress, phase.ms)
        if (elapsed >= total) return resolve()
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    })

  const sheetRect = (): Rect => {
    const box = parts.sheet?.getBoundingClientRect()
    return box ? { x: box.left, y: box.top, w: box.width, h: box.height } : { x: 0, y: 0, w: 0, h: 0 }
  }

  const firstFrame = (move: RoomMove, a: Side | null, b: Side | null, stage: Stage) => {
    const first = move.phases[0]!
    return frameAt(first.kind, 0, first.ms, a, b, stage)
  }

  const playMove = (move: RoomMove, a: Side | null, b: Side | null, stage: Stage, go = () => {}) => {
    skipping = false
    paint(firstFrame(move, a, b, stage), stage)
    return run(
      move,
      (kind, u, ms) => paint(frameAt(kind, u, ms, a, b, stage), stage),
      go,
      () => {
        if (b && !b.page.surface && b.surface !== 'board') b.page = measurePage()
      },
    )
  }

  const show = async (first: Frame, stage: Stage) => {
    paint(first, stage)
    if (!(await ready(root!, READY_BUDGET[motion.kind])) || ended) return false
    parts.back!.style.visibility = 'visible'
    return true
  }

  const placeAtCounter = async (stage: Stage, zoomed: boolean, day: string) => {
    arrived = true
    setStaying(true)
    const leaving = openPlacing(day, zoomed)
    flush()
    paintCard(null)
    const left = await leaving
    setStaying(false)
    stage.sheet = left ?? sheetRect()
  }

  const playShow = (chefShow: ChefShow) =>
    new Promise<void>((resolve) => {
      skippingShow = false
      setCue({ show: chefShow, skipped: () => skippingShow || ended, done: resolve })
    })

  const closeUp = (playing: Promise<void>, stage: Stage, near: Camera) =>
    new Promise<void>((resolve) => {
      if (reducedMotion()) return void playing.then(resolve)
      const start = performance.now()
      let outAt: number | null = null
      let reached = 0
      void playing.then(() => {
        outAt = performance.now()
      })
      const tick = (now: number) => {
        if (ended) return resolve()
        const k = outAt === null ? ease(span(now - start, 0, SHOW_ZOOM.in)) : reached * (1 - ease(span(now - outAt, 0, SHOW_ZOOM.out)))
        if (outAt === null) reached = k
        paint({ ...ROOM_FRAME, camera: zoomBetween(ROOM_CAMERA, near, k) }, stage)
        if (outAt !== null && now - outAt >= SHOW_ZOOM.out) return resolve()
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    })

  const settleIn = (view: ChefView) => {
    chefName = view.name
    const form = residentForm(view.scenes, view.form)
    setWall(view.wall)
    setResident(form && { sprite: spriteOf(form), name: view.name, atCounter: view.scenes.length > 0 })
    setBundled(view.scenes[0]?.kind === 'arrived')
  }

  const backToRoom = (from: Camera, stage: Stage) =>
    new Promise<void>((resolve) => {
      if (reducedMotion()) return resolve()
      const start = performance.now()
      const tick = (now: number) => {
        if (ended) return resolve()
        const k = span(now - start, 0, SHOW_ZOOM.out)
        paint({ ...ROOM_FRAME, camera: zoomBetween(from, ROOM_CAMERA, ease(k)) }, stage)
        if (k >= 1) return resolve()
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    })

  const handOver = async () => {
    for (let i = 0; i < 4; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
  }

  const playScene = async (next: SceneView, room: RoomLayout, stage: Stage, opened: boolean) => {
    let last = ROOM_CAMERA
    void handOver().then(() => {
      setBundled(false)
      setResident(null)
    })
    await new Promise<void>((resolve) =>
      setScene({
        scene: next,
        opened,
        near: showFocus(room),
        name: () => chefName,
        aim: (camera) => {
          last = camera
          paint({ ...ROOM_FRAME, camera }, stage)
        },
        tell: setHud,
        hang: () => {
          if (next.kind !== 'graduated') return
          setFresh(next.photo.chefId)
          setWall((photos) => [...photos.filter((p) => p.slot !== next.photo.slot), next.photo])
        },
        ended: () => ended,
        done: resolve,
      }),
    )
    if (ended) return
    if (next.kind !== 'graduated') {
      setResident({ sprite: next.kind === 'grew' ? spriteOf(next.to.form) : 'baby', name: chefName, atCounter: true })
      await handOver()
    }
    setScene(null)
    void call(client.api.chef.sights.$post({ json: { chefId: next.chefId, sight: sightOf(next) } }))
      .then(() => revalidate(getChef.key))
      .catch(() => undefined)
    await backToRoom(last, stage)
  }

  const playScenes = async (scenes: SceneView[], room: RoomLayout, stage: Stage, opened = false) => {
    for (const next of scenes) if (!ended) await playScene(next, room, stage, opened)
  }

  let named: (() => void) | null = null
  const nameInRoom = () =>
    new Promise<void>((resolve) => {
      setHud({ ...QUIET, ask: 'name' })
      named = () => {
        setResident((now) => now && { ...now, name: chefName, atCounter: false })
        resolve()
      }
    })

  const answerName = (name: string | null) => {
    if (name !== null) chefName = name
    setHud(QUIET)
    if (named) named()
    else scene()?.press?.('button')
    named = null
  }

  const rest = async (room: RoomLayout, stage: Stage, from: Side | null, pull: RoomMove | null, chefShow: ChefShow | null) => {
    const leaving = pull !== null && from !== null
    const arriving = getChef().then(
      (chef) => {
        if (!ended) settleIn(chef)
        return chef.scenes
      },
      () => [],
    )
    if (!(await show(leaving ? firstFrame(pull, from, null, stage) : ROOM_FRAME, stage))) return finish(true)
    if (leaving) await playMove(pull, from, null, stage)
    const scenes = await arriving
    if (ended) return
    const arrivals = scenes.filter((s) => s.kind === 'arrived')
    if (chefShow) await playScenes(arrivals, room, stage)
    if (chefShow && !ended) {
      paint(ROOM_FRAME, stage)
      setResident({ sprite: chefShow.sprite, name: chefName, atCounter: false })
      await closeUp(playShow(chefShow), stage, framing(showFocus(room), SHOW_ZOOM.fill, stage.area))
    }
    if (chefShow || arrivals.length === 0) await playScenes(scenes.filter((s) => s.kind !== 'arrived'), room, stage)
    const counter = sideOf(room, 'place')!
    while (!ended) {
      paint(ROOM_FRAME, stage)
      setStaying(true)
      setResting(true)
      const picked = await waitForPick()
      setResting(false)
      setStaying(false)
      if (ended) return
      if (picked === 'bundle') {
        await playScenes(scenes, room, stage, true)
        continue
      }
      if (picked === 'name') {
        await nameInRoom()
        continue
      }
      if (typeof picked === 'object') {
        await new Promise<void>((resolve) => {
          closeReading = resolve
          setReading(picked)
        })
        continue
      }
      const tab = picked
      const enter = enterMove(stopOf(tab)!, reducedMotion())
      if (tab !== 'place') {
        restoreScroll = 0
        if (enter) await playMove(enter, null, sideOf(room, tab), stage, () => navigate(tab))
        else navigate(tab)
        return finish(true)
      }
      if (enter) await playMove(enter, null, counter, stage)
      if (ended) return
      await placeAtCounter(stage, enter !== null, dayToPlace(location))
      arrived = false
      if (ended) return
      const back = pullMove(stopOf('place')!, reducedMotion())
      if (enter && back) await playMove(back, counter, null, stage)
    }
  }

  const start = async () => {
    if (fading) {
      await run(motion.move, (kind, u) => fadePage(kind === 'fade-out' ? 1 - u : u), motion.go, () => undefined)
      return finish(true)
    }
    const room = measureRoom()
    page = stagePage()
    if (!room || !page || !root || !parts.back) return finish(true)
    setLayout(room)
    flush()
    const from = sideOf(room, motion.from)
    if (from) from.page = measurePage()
    const { view } = page
    const stage: Stage = {
      area: room.area,
      view,
      full: { x: 0, y: 0, w: view.w, h: view.h },
      aspect: view.w / view.h,
      scrolled: page.scrolled,
      sheet: sheetRect(),
      restore: false,
    }
    if (motion.kind === 'rest') return rest(room, stage, from, motion.pull, motion.show)
    const to = sideOf(room, motion.to)
    if (!to || (motion.kind !== 'launch' && !from)) return finish(true)
    const firstMove = motion.kind === 'visit' ? motion.visit.out : motion.move
    if (!(await show(firstFrame(firstMove, from, to, stage), stage))) return finish(true)
    if (motion.kind !== 'visit') {
      await playMove(motion.move, from, to, stage, motion.kind === 'move' ? motion.go : undefined)
      return finish(true)
    }
    await playMove(motion.visit.out, from, to, stage)
    if (ended) return
    await placeAtCounter(stage, true, motion.day)
    if (ended) return
    stage.restore = true
    restoreScroll = stage.scrolled
    await playMove(motion.visit.back, to, from!, stage)
    finish(true)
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
          aria-hidden={resting() ? undefined : 'true'}
          class="fixed inset-0 z-[17] overflow-hidden bg-wall"
          data-room={motion.kind}
          data-room-resting={resting() ? '' : undefined}
        >
          <div ref={(el) => (parts.back = el)} class="invisible absolute inset-0 origin-top-left">
            <Show when={layout()}>{(room) => <RoomScene room={room()} parts={parts} resting={resting()} cue={cue()} scene={scene()} resident={resident()} bundled={bundled()} wall={wall()} fresh={fresh()} />}</Show>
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
        <Show when={motion.kind === 'visit' || motion.kind === 'rest'}>
          <div aria-hidden="true" class="pointer-events-none fixed inset-0 z-[21] overflow-hidden">
            <div ref={(el) => (parts.dim = el)} class="absolute inset-0 bg-ink opacity-0" />
            <div
              ref={(el) => (parts.card = el)}
              class="absolute overflow-hidden border-[2.5px] border-b-0 border-ink bg-surface shadow-hard-sm"
              style={{ display: 'none' }}
              data-room-card
            >
              <div ref={(el) => (parts.stripe = el)} class="border-b-2 border-ink bg-accent" />
            </div>
            <div
              ref={(el) => (parts.sheet = el)}
              class="invisible absolute inset-x-0 bottom-0 mx-auto h-[min(88dvh,calc(100dvh-env(safe-area-inset-top)))] w-full max-w-xl"
            />
          </div>
        </Show>
      </Show>
      <Show when={layout()}>
        {(room) => <SceneHud hud={hud()} area={room().area} onPress={() => scene()?.press?.('button')} />}
      </Show>
      <Show when={hud().ask === 'name'}>
        <NamingSheet name={chefName} onNamed={(name) => answerName(name)} onLater={() => answerName(null)} />
      </Show>
      <Show when={reading()}>
        {(open) => (
          <ChefPagesSheet
            chefId={open().chefId}
            onClose={() => {
              setReading(null)
              closeReading?.()
              closeReading = null
            }}
          />
        )}
      </Show>
      <Show when={!staying() && hud().ask !== 'name' && !reading()}>
        <div
          class="fixed inset-0 z-[25]"
          onPointerDown={() => {
            if (motion.kind === 'visit' || motion.kind === 'rest') {
              skipping = true
              skippingShow = true
              scene()?.press?.('room')
            }
            else finish(true)
          }}
          data-room-skip
        />
      </Show>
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

function RoomScene(props: {
  room: RoomLayout
  parts: Parts
  resting: boolean
  cue: ChefCue | null
  scene: SceneCue | null
  resident: Resident | null
  bundled: boolean
  wall: ChefView['wall']
  fresh: string | null
}) {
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
      <WallPhotos room={props.room} photos={props.wall} fresh={props.fresh} onOpen={props.resting ? (chefId) => pickFromRoom({ chefId }) : undefined} />
      <For each={props.room.floor}>
        {(placed) => (
          <>
            <div
              class="absolute rounded-[50%] bg-[radial-gradient(circle,rgb(42_29_21/0.45)_1px,transparent_1.4px)] bg-size-[4px_4px]"
              style={{
                'z-index': depthOf(placed),
                left: `${placed.x + placed.w * 0.06}px`,
                top: `${placed.y + placed.h - 5 * props.room.unit}px`,
                width: `${placed.w * 0.88}px`,
                height: `${9 * props.room.unit}px`,
              }}
            />
            <div class="absolute" style={{ ...box(placed), 'z-index': depthOf(placed) }} data-room-object={placed.id}>
              <img data-room-asset src={placed.object.src} alt="" draggable={false} class="absolute inset-0 size-full" />
              <Show when={placed.object.entry.surface === 'screen'}>
                <TvScreen placed={placed} parts={props.parts} />
              </Show>
              <Show when={placed.object.entry.pin}>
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
              <Show when={placed.object.entry.surface === 'board' && placed.object.entry}>
                {(entry) => (
                  <div
                    ref={(el) => (props.parts.boardCard = el)}
                    class="absolute overflow-hidden rounded-[6%] border-[1.5px] border-ink bg-surface"
                    style={fraction(inset(entry().rect, BOARD_CARD), placed.object.size)}
                    data-board-card
                  >
                    <div class="h-[12%] border-b border-ink bg-accent" />
                  </div>
                )}
              </Show>
              <Show when={placed.object.entry.surface === 'book' && placed.object.entry}>
                {(entry) => (
                  <div
                    ref={(el) => (props.parts.slot = el)}
                    class="absolute bg-ink"
                    style={{ ...fraction(entry().rect, placed.object.size), display: 'none' }}
                  />
                )}
              </Show>
            </div>
            <Show when={props.resting}>
              <button
                type="button"
                class="absolute"
                style={{ ...box(placed), 'z-index': depthOf(placed) }}
                aria-label={placed.object.label}
                onClick={() => pickFromRoom(placed.object.tab)}
                data-room-pick={placed.id}
              />
            </Show>
          </>
        )}
      </For>
      <Show when={props.bundled}>
        <RestingBundle room={props.room} onOpen={() => pickFromRoom('bundle')} />
      </Show>
      <Show when={props.resting && props.resident && !props.resident.name}>
        <button
          type="button"
          class="absolute z-[10001] flex min-h-11 -translate-x-1/2 -translate-y-full items-center"
          style={{ left: `${counterSpots(props.room).counter.x}px`, top: `${props.room.area.h - 4}px` }}
          onClick={() => pickFromRoom('name')}
        >
          <span class="rounded-full border-2 border-ink bg-highlight px-2.5 py-1 text-xs font-black whitespace-nowrap text-ink">名前をつける</span>
        </button>
      </Show>
      <ChefActor room={props.room} cue={props.cue} resident={props.resident} resting={props.resting} onOpen={() => pickFromRoom({ chefId: null })} />
      <Show when={props.scene} keyed>
        {(cue) => <SceneStage room={props.room} cue={cue} />}
      </Show>
    </>
  )
}

const depthOf = (placed: PlacedFloorObject) => Math.round(placed.y + placed.h)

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
