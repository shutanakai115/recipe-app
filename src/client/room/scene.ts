import type { Stop, Surface } from '~/lib/room-moves'

export type RoomTab = '/' | '/dishes' | 'place' | '/shopping' | '/settings'
export type Rect = { x: number; y: number; w: number; h: number }

type Asset = { src: string; size: [number, number] }

type FloorObject = Asset & {
  id: string
  tab: RoomTab
  label: string
  row: 'back' | 'front'
  center?: number
  height: { ofRoom: number; ofColumn: number }
  entry: { surface: Surface; rect: Rect; pin?: { rect: Rect; behind: string; edge: { y: number; h: number } } }
  lamp?: { cx: number; cy: number; r: number }
}

export const FLOOR_OBJECTS: FloorObject[] = [
  {
    id: 'tv',
    tab: '/',
    label: 'テレビ(予定)',
    src: '/room/tv.webp',
    size: [882, 1154],
    row: 'front',
    height: { ofRoom: 0.25, ofColumn: 2.6 },
    entry: { surface: 'screen', rect: { x: 65, y: 375, w: 502, h: 413 } },
    lamp: { cx: 355, cy: 880, r: 50 },
  },
  {
    id: 'shelf',
    tab: '/dishes',
    label: '本棚(料理)',
    src: '/room/shelf.webp',
    size: [531, 1181],
    row: 'back',
    center: 0.18,
    height: { ofRoom: 0.32, ofColumn: 4 },
    entry: { surface: 'book', rect: { x: 207, y: 332, w: 70, h: 132 } },
  },
  {
    id: 'counter',
    tab: 'place',
    label: '調理台(献立に追加)',
    src: '/room/counter.webp',
    size: [646, 1123],
    row: 'back',
    center: 0.5,
    height: { ofRoom: 0.27, ofColumn: 3 },
    entry: { surface: 'board', rect: { x: 100, y: 446, w: 196, h: 160 } },
  },
  {
    id: 'fridge',
    tab: '/shopping',
    label: '冷蔵庫(買い物)',
    src: '/room/fridge.webp',
    size: [540, 1182],
    row: 'back',
    center: 0.83,
    height: { ofRoom: 0.34, ofColumn: 4 },
    entry: {
      surface: 'memo',
      rect: { x: 232, y: 119, w: 154, h: 157 },
      pin: { rect: { x: 278, y: 83, w: 68, h: 68 }, behind: '#f5e7d3', edge: { y: 114, h: 9 } },
    },
  },
  {
    id: 'phone',
    tab: '/settings',
    label: '電話(設定)',
    src: '/room/phone.webp',
    size: [809, 1047],
    row: 'front',
    height: { ofRoom: 0.25, ofColumn: 2.6 },
    entry: { surface: 'phone', rect: { x: 0, y: 0, w: 809, h: 1047 } },
  },
]

export function stopOf(tab: RoomTab): Stop | null {
  const column = FLOOR_OBJECTS.findIndex((o) => o.tab === tab)
  const object = FLOOR_OBJECTS[column]
  return object ? { surface: object.entry.surface, column } : null
}

type WallObject = Asset & { id: string; sky?: Rect }

const WINDOW: WallObject = {
  id: 'window',
  src: '/room/window.webp',
  size: [1063, 737],
  sky: { x: 245, y: 49, w: 575, h: 640 },
}
const CLOCK: WallObject = { id: 'clock', src: '/room/clock.webp', size: [1113, 1110] }

export const ROOM_ASSETS = [...FLOOR_OBJECTS, WINDOW, CLOCK].map((o) => o.src)

const WALL_LINE = 0.5
const BACK_FEET = 0.03
const FRONT_FEET = 0.955
const SIDE_MARGIN = 0.04

export type Placed = Rect & { id: string }
export type PlacedFloorObject = Placed & { object: FloorObject }
export type Area = { w: number; h: number }
export type RoomLayout = {
  unit: number
  wallY: number
  area: Area
  sign: { x: number; y: number; scale: number }
  floor: PlacedFloorObject[]
  wall: (Placed & { object: WallObject })[]
}

export function layoutRoom(view: {
  width: number
  height: number
  tabBarHeight: number
  tabCenters: number[]
  tabsWidth: number
}): RoomLayout {
  const room = view.height - view.tabBarHeight
  const column = view.tabsWidth / 5
  const left = (view.tabCenters[0] ?? column / 2) - column / 2
  const margin = column * SIDE_MARGIN
  const wallY = room * WALL_LINE
  const feet = { back: wallY + room * BACK_FEET, front: room * FRONT_FEET }
  const floor = FLOOR_OBJECTS.flatMap((object, i) => {
    const cx = object.center === undefined ? view.tabCenters[i] : left + view.tabsWidth * object.center
    if (cx === undefined) return []
    const h = Math.min(object.height.ofRoom * room, object.height.ofColumn * column)
    const w = (h * object.size[0]) / object.size[1]
    const x = Math.min(Math.max(cx - w / 2, left + margin), left + view.tabsWidth - margin - w)
    return [{ id: object.id, object, x, y: feet[object.row] - h, w, h }]
  }).sort((a, b) => Number(a.object.row === 'front') - Number(b.object.row === 'front'))
  const top = Math.min(wallY, ...floor.filter((o) => o.object.row === 'back').map((o) => o.y))
  const counter = floor.find((o) => o.id === 'counter')!
  const fridge = floor.find((o) => o.id === 'fridge')!
  const windowH = Math.min(room * 0.164, counter.y - room * 0.095)
  const windowW = (windowH * WINDOW.size[0]) / WINDOW.size[1]
  const clockW = room * 0.064
  const unit = view.tabsWidth / 390
  return {
    unit,
    wallY,
    area: { w: view.width, h: room },
    sign: { x: left + view.tabsWidth / 2, y: top * 0.2, scale: Math.min(unit * 1.3, top / 170) },
    floor,
    wall: [
      {
        id: WINDOW.id,
        object: WINDOW,
        x: counter.x + counter.w / 2 - windowW / 2,
        y: counter.y - room * 0.01 - windowH,
        w: windowW,
        h: windowH,
      },
      {
        id: CLOCK.id,
        object: CLOCK,
        x: fridge.x + fridge.w / 2 - clockW / 2,
        y: fridge.y - room * 0.028 - clockW,
        w: clockW,
        h: clockW,
      },
    ],
  }
}

export function counterSpots(room: RoomLayout) {
  const counter = room.floor.find((o) => o.id === 'counter')!
  return {
    counter: { x: counter.x + counter.w / 2, y: counter.y + counter.h + 24 * room.unit },
    counterTop: { x: counter.x + counter.w * 0.82, y: counter.y + counter.h * 0.57 },
  }
}

const PHOTO = { w: 40, h: 62, gap: 12, rim: 4.5 }

export function photoSpot(room: RoomLayout, slot: number): Rect {
  const shelf = room.floor.find((o) => o.id === 'shelf')!
  const u = room.unit
  const pair = PHOTO.w * 2 + PHOTO.gap
  const left = Math.max(shelf.x + shelf.w / 2 - (pair / 2 + 4) * u, PHOTO.rim * u)
  return { x: left + slot * (PHOTO.w + PHOTO.gap) * u, y: shelf.y - (PHOTO.h + 14) * u, w: PHOTO.w * u, h: PHOTO.h * u }
}

export const fraction = (rect: Rect, size: [number, number]) => ({
  left: `${(rect.x / size[0]) * 100}%`,
  top: `${(rect.y / size[1]) * 100}%`,
  width: `${(rect.w / size[0]) * 100}%`,
  height: `${(rect.h / size[1]) * 100}%`,
})

export const within = (placed: PlacedFloorObject, rect: Rect): Rect => {
  const [w, h] = placed.object.size
  return {
    x: placed.x + (rect.x / w) * placed.w,
    y: placed.y + (rect.y / h) * placed.h,
    w: (rect.w / w) * placed.w,
    h: (rect.h / h) * placed.h,
  }
}

export function fitAspect(rect: Rect, aspect: number): Rect {
  const w = Math.min(rect.w, rect.h * aspect)
  const h = w / aspect
  return { x: rect.x + (rect.w - w) / 2, y: rect.y + (rect.h - h) / 2, w, h }
}

export const inset = (rect: Rect, by: number): Rect => ({
  x: rect.x + rect.w * by,
  y: rect.y + rect.h * by,
  w: rect.w * (1 - 2 * by),
  h: rect.h * (1 - 2 * by),
})

const mix = (a: number, b: number, t: number) => a + (b - a) * t

export const mixRect = (a: Rect, b: Rect, t: number): Rect => ({
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
  w: mix(a.w, b.w, t),
  h: mix(a.h, b.h, t),
})

export const span = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)))
export const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

export type Camera = { x: number; y: number; scale: number }

export const ROOM_CAMERA: Camera = { x: 0, y: 0, scale: 1 }

export const cameraTransform = (c: Camera) => `translate(${c.x}px, ${c.y}px) scale(${c.scale})`

export const onto = (rect: Rect, target: Rect): Camera => {
  const scale = target.w / rect.w
  return { x: target.x - rect.x * scale, y: target.y - rect.y * scale, scale }
}

export function framing(rect: Rect, fill: number, area: Area): Camera {
  const scale = fill * Math.min(area.w / rect.w, area.h / rect.h)
  return { x: area.w / 2 - (rect.x + rect.w / 2) * scale, y: area.h / 2 - (rect.y + rect.h / 2) * scale, scale }
}

export function zoomBetween(a: Camera, b: Camera, t: number): Camera {
  const k = b.scale / a.scale
  if (Math.abs(k - 1) < 1e-6) return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), scale: a.scale }
  const kt = k ** t
  const fx = (b.x - k * a.x) / (1 - k)
  const fy = (b.y - k * a.y) / (1 - k)
  return { x: fx + kt * (a.x - fx), y: fy + kt * (a.y - fy), scale: a.scale * kt }
}

export function travelVia(a: Camera, b: Camera, via: Camera, t: number, area: Area): Camera {
  const focus = { x: area.w / 2, y: area.h / 2 }
  const center = (c: Camera) => ({ x: (focus.x - c.x) / c.scale, y: (focus.y - c.y) / c.scale })
  const [ca, cb, cv] = [center(a), center(b), center(via)]
  const bend = { x: 2 * cv.x - (ca.x + cb.x) / 2, y: 2 * cv.y - (ca.y + cb.y) / 2 }
  const curve = (p: number, q: number, r: number) => (1 - t) ** 2 * p + 2 * t * (1 - t) * q + t ** 2 * r
  const c = { x: curve(ca.x, bend.x, cb.x), y: curve(ca.y, bend.y, cb.y) }
  const [la, lb, lv] = [Math.log(a.scale), Math.log(b.scale), Math.log(via.scale)]
  const scale = Math.exp(mix(la, lb, t) + (lv - (la + lb) / 2) * 4 * t * (1 - t))
  return { x: focus.x - c.x * scale, y: focus.y - c.y * scale, scale }
}
