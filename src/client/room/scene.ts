export type RoomTab = '/' | '/dishes' | 'register' | '/shopping' | '/settings'
export type Rect = { x: number; y: number; w: number; h: number }

type Asset = { src: string; size: [number, number] }

type FloorObject = Asset & {
  id: string
  tab: RoomTab
  height: number
  dx?: number
  screen?: Rect
  lamp?: { cx: number; cy: number; r: number }
}

export const SCENE_WIDTH = 390
const FLOOR_DEPTH = 46
const FEET = 12
const SIGN = 360

export const FLOOR_OBJECTS: FloorObject[] = [
  {
    id: 'tv',
    tab: '/',
    src: '/room/tv.webp',
    size: [882, 1154],
    height: 110,
    dx: 5,
    screen: { x: 65, y: 375, w: 502, h: 413 },
    lamp: { cx: 355, cy: 880, r: 50 },
  },
  { id: 'shelf', tab: '/dishes', src: '/room/shelf.webp', size: [531, 1181], height: 150 },
  { id: 'counter', tab: 'register', src: '/room/counter.webp', size: [646, 1123], height: 128 },
  { id: 'fridge', tab: '/shopping', src: '/room/fridge.webp', size: [540, 1182], height: 152 },
  { id: 'phone', tab: '/settings', src: '/room/phone.webp', size: [809, 1047], height: 100, dx: -2 },
]

type WallObject = Asset & { id: string; width: number; cx: number; bottom: number; sky?: Rect }

export const WALL_OBJECTS: WallObject[] = [
  {
    id: 'window',
    src: '/room/window.webp',
    size: [1063, 737],
    width: 176,
    cx: 150,
    bottom: 164,
    sky: { x: 245, y: 49, w: 575, h: 640 },
  },
  { id: 'clock', src: '/room/clock.webp', size: [1113, 1110], width: 46, cx: 318, bottom: 214 },
]

export const ROOM_ASSETS = [...FLOOR_OBJECTS, ...WALL_OBJECTS].map((o) => o.src)

export type Placed = Rect & { id: string }
export type PlacedFloorObject = Placed & { object: FloorObject }
export type RoomLayout = {
  unit: number
  floorY: number
  focus: { x: number; y: number }
  sign: { x: number; y: number }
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
  const unit = view.tabsWidth / SCENE_WIDTH
  const floorY = view.height - view.tabBarHeight - FLOOR_DEPTH * unit
  const left = (view.tabCenters[0] ?? 0) - view.tabsWidth / 10
  const floor = FLOOR_OBJECTS.flatMap((object, i) => {
    const cx = view.tabCenters[i]
    if (cx === undefined) return []
    const h = object.height * unit
    const w = (h * object.size[0]) / object.size[1]
    return [{ id: object.id, object, x: cx + (object.dx ?? 0) * unit - w / 2, y: floorY + FEET * unit - h, w, h }]
  })
  const wall = WALL_OBJECTS.map((object) => {
    const w = object.width * unit
    const h = (w * object.size[1]) / object.size[0]
    return { id: object.id, object, x: left + object.cx * unit - w / 2, y: floorY - object.bottom * unit - h, w, h }
  })
  return {
    unit,
    floorY,
    focus: { x: view.width / 2, y: (view.height - view.tabBarHeight) / 2 },
    sign: { x: left + (SCENE_WIDTH / 2) * unit, y: floorY - SIGN * unit },
    floor,
    wall,
  }
}

export const fraction = (rect: Rect, size: [number, number]) => ({
  left: `${(rect.x / size[0]) * 100}%`,
  top: `${(rect.y / size[1]) * 100}%`,
  width: `${(rect.w / size[0]) * 100}%`,
  height: `${(rect.h / size[1]) * 100}%`,
})

export type Camera = { x: number; y: number; scale: number }

export const cameraOn = (point: { x: number; y: number }, scale: number, focus: { x: number; y: number }): Camera => ({
  x: focus.x - point.x * scale,
  y: focus.y - point.y * scale,
  scale,
})

export const cameraTransform = (c: Camera) => `translate(${c.x}px, ${c.y}px) scale(${c.scale})`

export function screenCenter(placed: PlacedFloorObject) {
  const s = placed.object.screen
  if (!s) return centerOf(placed)
  const [w, h] = placed.object.size
  return { x: placed.x + ((s.x + s.w / 2) / w) * placed.w, y: placed.y + ((s.y + s.h / 2) / h) * placed.h }
}

export const centerOf = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })
