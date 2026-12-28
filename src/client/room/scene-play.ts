import type { SceneBeat } from '~/lib/chef-beats'
import { type Sprite, spriteOf } from '~/lib/chef-show'
import { GROWN_HEAD, grownLine } from '~/lib/chef-scenes'
import { formatDay } from '~/lib/dates'
import type { ChefView, SceneView } from '~/worker/chef'
import { type Camera, ROOM_CAMERA, type Rect, type RoomLayout, counterSpots, ease, framing, photoSpot, span, zoomBetween } from './scene'
import { ASPECT, COOK_A, COOK_B, HEIGHT, IDLE_A, IDLE_B, POP, WALK_A, WALK_B, WIND } from './sprites'

type Farewell = Extract<SceneView, { kind: 'graduated' }>

export type Card = { head: string; sub: string; bright: boolean; at: { x: number; y: number } | null }
export type Shade = { sprite: Sprite; frame: number; x: number; y: number; h: number; op: number; sx: number; sy: number; lit: boolean }
export type Look = {
  camera: Camera
  sprite: Sprite | null
  frame: number
  x: number
  y: number
  dir: 1 | -1
  lift: number
  sx: number
  sy: number
  dark: boolean
  bundle: 'shut' | 'open' | null
  tilt: number
  hop: number
  dim: number
  spot: number
  spotX: number
  shade: Shade | null
  print: number
  burst: number
  dish: number
  tint: number
  bubble: string | null
  card: Card | null
  hung: boolean
}

export type Stage = {
  look: Look
  u: number
  at: { x: number; y: number }
  still: boolean
  frames: Record<'near' | 'close' | 'wide' | 'wall', Camera>
  chefName: () => string
}

type Moment = (stage: Stage, k: number, t: number, beat: SceneBeat) => void
type Drawn = { enter?: (stage: Stage, beat: SceneBeat) => void; step?: Moment }

const wave = (stage: Stage, t: number, ms: number, a: number, b: number) => (stage.still ? a : Math.floor(t / ms) % 2 ? b : a)
const breathe = (stage: Stage, t: number, ms = 900) => (stage.look.frame = wave(stage, t, ms, IDLE_A, IDLE_B))
const jump = (stage: Stage, k: number, height: number) =>
  (stage.look.lift = stage.still ? 0 : Math.sin(Math.min(1, Math.max(0, k)) * Math.PI) * height * stage.u)
const bounce = (stage: Stage, t: number) => {
  const cycle = t % 800
  stage.look.frame = cycle > 280 ? POP : WIND
  jump(stage, (cycle - 280) / 520, 8)
}
export const wiggle = (still: boolean, t: number, every = 1500) =>
  still || t % every > 420 ? 0 : Math.sin(((t % every) / 420) * Math.PI * 4) * 7

const say = (bubble: string | null, frame = IDLE_A): Drawn => ({
  enter: ({ look }) => Object.assign(look, { bubble, frame, card: null }),
})

function pan(to: (stage: Stage) => Camera, enter?: (stage: Stage) => void): Drawn {
  let from = ROOM_CAMERA
  return {
    enter: (stage) => {
      from = stage.look.camera
      enter?.(stage)
    },
    step: (stage, k) => (stage.look.camera = zoomBetween(from, to(stage), ease(k))),
  }
}

function walk(dx: number, dy: number, camera?: (stage: Stage) => Camera): Drawn {
  let from = { x: 0, y: 0, camera: ROOM_CAMERA }
  return {
    enter: ({ look, at, u }) => {
      from = { x: look.x, y: look.y, camera: look.camera }
      look.dir = at.x + dx * u < look.x ? -1 : 1
    },
    step: (stage, k, t) => {
      const { look, at, u } = stage
      look.x = from.x + (at.x + dx * u - from.x) * k
      look.y = from.y + (at.y + dy * u - from.y) * k
      look.frame = k < 1 ? wave(stage, t, 190, WALK_A, WALK_B) : IDLE_A
      if (camera) look.camera = zoomBetween(from.camera, camera(stage), ease(span(k, 0, 0.5)))
    },
  }
}

const SPOT_FEET = 61
const shadeHeight = (sprite: Sprite, grow: number, tallest: number, widest: number) =>
  Math.min(HEIGHT[sprite] * grow, tallest, widest / ASPECT[sprite])
const shadeOf = (stage: Stage, sprite: Sprite, h: number, more: Partial<Shade> = {}): Shade => ({
  sprite,
  frame: IDLE_A,
  x: stage.at.x,
  y: stage.at.y - SPOT_FEET * stage.u,
  h: h * stage.u,
  op: 0,
  sx: 1,
  sy: 1,
  lit: false,
  ...more,
})

const arrival = (): Record<string, Drawn> => ({
  near: pan((s) => s.frames.close, ({ look }) => (look.bundle = 'shut')),
  bundle: {
    step: (stage, _k, t) => {
      stage.look.tilt = wiggle(stage.still, t)
      stage.look.bubble = t % 3000 > 1500 ? '……' : null
    },
  },
  rustle: {
    enter: ({ look }) => Object.assign(look, { bubble: null, tilt: 0 }),
    step: (stage, k) => (stage.look.hop = stage.still ? 0 : Math.sin(k * Math.PI) * 10 * stage.u),
  },
  unwrap: {
    enter: ({ look, at, u }) =>
      Object.assign(look, { bundle: 'open', hop: 0, sprite: 'baby', x: at.x, y: at.y + 5 * u, dir: 1, frame: WIND }),
    step: (stage, k) => (stage.look.sy = stage.still ? 1 : 0.75 + 0.25 * Math.min(1, k * 3)),
  },
  stare: say(null),
  mutter: say('……', IDLE_B),
  stretch: { enter: ({ look }) => Object.assign(look, { bubble: null, frame: POP }), step: (stage, k) => jump(stage, k, 10) },
  naming: {
    enter: ({ look }) => Object.assign(look, { lift: 0, bubble: null }),
    step: (stage, _k, t) => breathe(stage, t),
  },
  named: {
    enter: ({ look, chefName }) => {
      const name = chefName()
      look.card = name
        ? { head: name, sub: '今日から、うちの子', bright: true, at: null }
        : { head: 'うちの子が来た', sub: '名前は、あとでつけられる', bright: true, at: null }
    },
    step: (stage, _k, t) => bounce(stage, t),
  },
})

function growth(scene: Extract<SceneView, { kind: 'grew' }>): Record<string, Drawn> {
  const before = spriteOf(scene.from)
  const after = spriteOf(scene.to.form)
  const small = shadeHeight(before, 2.25, 268, 270)
  const big = shadeHeight(after, 2.25, 268, 270)
  const squash = (shade: Shade, by: number) => Object.assign(shade, { sy: by, sx: 2 - by })
  let from = ROOM_CAMERA
  return {
    itch: pan((s) => s.frames.wide, ({ look }) => Object.assign(look, { sprite: before, frame: IDLE_B, bubble: 'むずむず' })),
    spotlight: {
      enter: (stage) => Object.assign(stage.look, { bubble: null, frame: IDLE_A, shade: shadeOf(stage, before, small) }),
      step: ({ look }, k) => Object.assign(look, { dim: 0.6 * k, spot: k, shade: { ...look.shade!, op: 0.85 * k } }),
    },
    sway: { step: (stage, _k, t) => (stage.look.shade!.frame = breathe(stage, t, 450)) },
    crouch: {
      enter: ({ look }) => (look.frame = IDLE_A),
      step: ({ look, still }, k) => still || squash(look.shade!, 1 - 0.3 * Math.sin((k * Math.PI) / 2)),
    },
    swell: {
      enter: (stage) => (stage.look.shade = shadeOf(stage, after, big, { op: 0.85 })),
      step: ({ look, still }, k) => still || squash(look.shade!, 1 + Math.sin(k * Math.PI * 2.2) * 0.16 * (1 - k)),
    },
    wonder: {
      enter: ({ look }) => (look.bubble = '……?'),
      step: (stage, k, t) => {
        stage.look.shade!.frame = wave(stage, t, 430, IDLE_A, IDLE_B)
        stage.look.dir = k > 0.3 && k < 0.75 ? -1 : 1
      },
    },
    catchUp: {
      enter: ({ look }) => Object.assign(look, { bubble: null, dir: 1 }),
      step: (stage, k) => {
        const e = ease(k)
        const feet = stage.at.y - SPOT_FEET * stage.u * (1 - e)
        stage.look.shade = shadeOf(stage, after, big + (HEIGHT[after] - big) * e, { y: feet, op: 0.85 + 0.15 * e })
      },
    },
    silhouette: { enter: ({ look }) => Object.assign(look, { sprite: after, dark: true, shade: null, spot: 0 }) },
    burst: {
      enter: ({ look }) => {
        from = look.camera
        Object.assign(look, { sprite: after, frame: POP, dir: 1, dark: false, dim: 0, spot: 0, shade: null, bubble: null })
      },
      step: (stage, k) => {
        stage.look.camera = zoomBetween(from, stage.frames.near, stage.still ? 1 : ease(Math.min(1, k * 1.6)))
        jump(stage, k * 1.2, 20)
        stage.look.burst = stage.still ? 0 : Math.min(1, k * 2)
      },
    },
    grown: {
      enter: ({ look }) =>
        Object.assign(look, {
          lift: 0,
          burst: 0,
          card: { head: GROWN_HEAD[scene.to.stage], sub: grownLine(scene.to), bright: true, at: null },
        }),
      step: (stage, _k, t) => breathe(stage, t, 700),
    },
  }
}

const KEEPSAKE_HEAD = {
  baby: 'はじめて来た日',
  toddler: 'よちよちになった日',
  apprentice: '見習いになった日',
  cook: '一人前になった日',
  head: '料理長になった日',
}

export const memoriesOf = (scene: Farewell) => scene.album.length + (scene.dish ? 1 : 0)

function farewell(scene: Farewell, room: RoomLayout): Record<string, Drawn> {
  const sprite = spriteOf(scene.form)
  const spotX = -30
  const cardAt = ({ at, u }: Stage, up: number) => ({ x: at.x + spotX * u, y: at.y - up * u })
  const remember = (stage: Stage, index: number) => {
    const { look, at, u } = stage
    const kept = scene.album[index]
    if (kept) {
      const h = shadeHeight(kept.sprite, 1.93, 172, 215)
      look.shade = shadeOf(stage, kept.sprite, h, { x: at.x + spotX * u, y: at.y - 67 * u, lit: true })
      look.card = { head: KEEPSAKE_HEAD[kept.stage], sub: formatDay(kept.on), bright: false, at: cardAt(stage, 277) }
      return
    }
    const { name, times } = scene.dish!
    look.shade = null
    look.card = { head: 'いちばん作った料理', sub: `${name}を、${times}回`, bright: false, at: cardAt(stage, 287) }
  }
  return {
    near: pan((s) => s.frames.near, ({ look }) => Object.assign(look, { sprite, frame: IDLE_A, dir: 1 })),
    settle: say(null),
    well: say('……あの', IDLE_B),
    pause: say(null),
    announce: say('店を、出すことにしました'),
    hush: say(null, IDLE_B),
    aside: walk(127, 47, () => ROOM_CAMERA),
    lightUp: { enter: ({ look }) => (look.spotX = spotX), step: ({ look }, k) => Object.assign(look, { dim: 0.6 * k, spot: k }) },
    memory: {
      enter: (stage, beat) => remember(stage, beat.index!),
      step: (stage, k, t) => {
        const op = Math.min(1, k / 0.15, (1 - k) / 0.12)
        const { shade } = stage.look
        if (shade) Object.assign(shade, { op, frame: wave(stage, t, 600, IDLE_A, IDLE_B) })
        stage.look.print = shade ? 0 : op
      },
    },
    lightDown: {
      enter: ({ look }) => Object.assign(look, { shade: null, print: 0, card: null }),
      step: ({ look }, k) => Object.assign(look, { dim: 0.6 * (1 - k), spot: 1 - k }),
    },
    return: walk(0, 0, (s) => s.frames.near),
    cook: {
      step: (stage, k, t) => {
        stage.look.bubble = k < 0.5 ? '最後に、ひと皿' : null
        stage.look.dir = 1
        stage.look.frame = wave(stage, t, 260, COOK_A, COOK_B)
      },
    },
    serve: {
      enter: ({ look }) => Object.assign(look, { bubble: null, frame: POP, dish: 1 }),
      step: (stage, k) => jump(stage, k * 1.4, 10),
    },
    farewell: {
      enter: ({ look, at, frames }) =>
        Object.assign(look, {
          ...{ sprite, x: at.x, y: at.y, dir: 1, lift: 0, camera: frames.near, dish: 1 },
          ...{ dim: 0, spot: 0, shade: null, print: 0, card: null, bubble: 'めしあがれ' },
        }),
      step: (stage, _k, t) => breathe(stage, t),
    },
    clear: { enter: say(null).enter, step: ({ look }, k) => (look.dish = 1 - k) },
    bow: say(null, IDLE_B),
    likewise: say('……こちらこそ', IDLE_B),
    stepOut: walk(67, 35, () => ROOM_CAMERA),
    halt: say(null, IDLE_B),
    turn: { enter: ({ look }) => Object.assign(look, { bubble: null, frame: IDLE_A, dir: -1 }) },
    silent: say('……', IDLE_B),
    goodbye: say('いってきます', IDLE_B),
    leave: leaving(room),
    gone: { enter: ({ look }) => Object.assign(look, { sprite: null, bubble: null }) },
    lightsOut: { step: ({ look }, k) => (look.tint = 0.75 * k) },
    empty: (() => {
      const approach = pan((s) => s.frames.near)
      return { enter: approach.enter, step: (stage, k, t, beat) => approach.step!(stage, stage.still ? 1 : Math.min(1, k * 2.2), t, beat) }
    })(),
    toWall: pan((s) => s.frames.wall),
    hang: {
      enter: (stage) =>
        Object.assign(stage.look, {
          ...{ sprite: null, bubble: null, card: null, dish: 0, dim: 0, spot: 0, shade: null, print: 0 },
          ...{ camera: stage.frames.wall, hung: true },
        }),
      step: ({ look }, k) => (look.tint = 0.75 - 0.45 * k),
    },
    departed: {
      enter: ({ look }) => {
        const head = scene.name ? `${scene.name}、旅立つ` : '旅立っていった'
        look.card = { head, sub: '自分の店を、出しに行った', bright: false, at: { x: room.area.w / 2, y: room.area.h * 0.86 } }
      },
      step: ({ look }, k) => (look.tint = 0.3 * (1 - span(k, 0.8, 1))),
    },
  }
}

function leaving(room: RoomLayout): Drawn {
  let from = 0
  return {
    enter: ({ look }) => {
      from = look.x
      Object.assign(look, { bubble: null, dir: 1 })
    },
    step: (stage, k, t) => {
      stage.look.x = from + (room.area.w + 110 * stage.u - from) * k
      stage.look.frame = wave(stage, t, 190, WALK_A, WALK_B)
    },
  }
}

export const drawnBy = (scene: SceneView, room: RoomLayout) =>
  scene.kind === 'arrived' ? arrival() : scene.kind === 'grew' ? growth(scene) : farewell(scene, room)

export function stageOf(room: RoomLayout, near: Rect, slot: number, still: boolean, chefName: () => string): Stage {
  const u = room.unit
  const { counter: at } = counterSpots(room)
  const around = (left: number, up: number, w: number, h: number) =>
    framing({ x: at.x - left * u, y: at.y - up * u, w: w * u, h: h * u }, 0.95, room.area)
  const photo = photoSpot(room, slot)
  return {
    u,
    at,
    still,
    chefName,
    frames: {
      near: framing(near, 0.95, room.area),
      close: around(62, 75, 124, 96),
      wide: around(157, 377, 314, 480),
      wall: framing({ x: photo.x + photo.w / 2 - 80 * u, y: photo.y - 55 * u, w: 160 * u, h: 200 * u }, 0.95, room.area),
    },
    look: {
      ...{ camera: ROOM_CAMERA, sprite: null, frame: IDLE_A, x: at.x, y: at.y, dir: 1, lift: 0, sx: 1, sy: 1, dark: false },
      ...{ bundle: null, tilt: 0, hop: 0, dim: 0, spot: 0, spotX: 0, shade: null, print: 0, burst: 0, dish: 0, tint: 0 },
      ...{ bubble: null, card: null, hung: false },
    },
  }
}
