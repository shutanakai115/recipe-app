import type { FormId, Outcome } from '~/lib/chef'
import type { Sprite } from '~/lib/chef-show'

export const HEIGHT: Record<Sprite, number> = {
  baby: 70,
  toddler: 95,
  'toddler-calm': 95,
  'apprentice-night': 115,
  'apprentice-adventure': 115,
  'apprentice-devoted': 115,
  'apprentice-together': 115,
  cook: 135,
  'cook-night-calm': 203,
  'cook-adventure-lively': 171,
  'cook-adventure-calm': 120,
  'cook-devoted-lively': 155,
  'cook-devoted-calm': 83,
  'cook-together-lively': 173,
  'cook-together-calm': 156,
  watcher: 150,
  devotee: 136,
  nightKing: 149,
  wanderer: 173,
  exploder: 104,
  duo: 148,
  'head-night-lively': 177,
  'head-night-calm': 221,
  'head-adventure-lively': 219,
  'head-adventure-calm': 147,
  'head-devoted-lively': 202,
  'head-devoted-calm': 104,
  'head-together-lively': 229,
  'head-together-calm': 177,
}
export const ASPECT: Record<Sprite, number> = {
  baby: 165 / 176,
  toddler: 168 / 215,
  'toddler-calm': 220 / 199,
  'apprentice-night': 270 / 246,
  'apprentice-adventure': 312 / 235,
  'apprentice-devoted': 206 / 237,
  'apprentice-together': 244 / 249,
  cook: 230 / 277,
  'cook-night-calm': 254 / 416,
  'cook-adventure-lively': 348 / 350,
  'cook-adventure-calm': 354 / 246,
  'cook-devoted-lively': 350 / 318,
  'cook-devoted-calm': 284 / 171,
  'cook-together-lively': 482 / 355,
  'cook-together-calm': 306 / 321,
  watcher: 140 / 303,
  devotee: 216 / 280,
  nightKing: 342 / 306,
  wanderer: 352 / 355,
  exploder: 270 / 213,
  duo: 302 / 303,
  'head-night-lively': 280 / 364,
  'head-night-calm': 242 / 454,
  'head-adventure-lively': 452 / 449,
  'head-adventure-calm': 474 / 302,
  'head-devoted-lively': 428 / 415,
  'head-devoted-calm': 330 / 213,
  'head-together-lively': 360 / 470,
  'head-together-calm': 384 / 364,
}

export type HeadSprite = Extract<Sprite, `head-${string}`>
type Bust = { height: number; cut: number; faceX: number }
export const BUST: Record<HeadSprite, Bust> = {
  'head-night-lively': { height: 150, cut: 0.66, faceX: 0.5 },
  'head-night-calm': { height: 205, cut: 0.48, faceX: 0.5 },
  'head-adventure-lively': { height: 145, cut: 0.66, faceX: 0.56 },
  'head-adventure-calm': { height: 112, cut: 0.7, faceX: 0.62 },
  'head-devoted-lively': { height: 138, cut: 0.66, faceX: 0.5 },
  'head-devoted-calm': { height: 98, cut: 1, faceX: 0.66 },
  'head-together-lively': { height: 126, cut: 0.78, faceX: 0.5 },
  'head-together-calm': { height: 126, cut: 0.78, faceX: 0.47 },
}
export const isHeadSprite = (form: FormId): form is HeadSprite => form in BUST

type Face = { x: number; y: number; size: number }
const FACE: Record<Sprite, Face> = {
  baby: { x: 0.5, y: 0.51, size: 0.78 },
  toddler: { x: 0.47, y: 0.48, size: 0.83 },
  'toddler-calm': { x: 0.5, y: 0.38, size: 0.73 },
  'apprentice-night': { x: 0.6, y: 0.31, size: 0.63 },
  'apprentice-adventure': { x: 0.41, y: 0.25, size: 0.5 },
  'apprentice-devoted': { x: 0.47, y: 0.37, size: 0.81 },
  'apprentice-together': { x: 0.48, y: 0.36, size: 0.61 },
  cook: { x: 0.59, y: 0.33, size: 0.69 },
  'cook-night-calm': { x: 0.44, y: 0.29, size: 0.57 },
  'cook-adventure-lively': { x: 0.51, y: 0.23, size: 0.43 },
  'cook-adventure-calm': { x: 0.55, y: 0.27, size: 0.38 },
  'cook-devoted-lively': { x: 0.47, y: 0.27, size: 0.43 },
  'cook-devoted-calm': { x: 0.73, y: 0.27, size: 0.55 },
  'cook-together-lively': { x: 0.49, y: 0.28, size: 0.57 },
  'cook-together-calm': { x: 0.54, y: 0.51, size: 0.66 },
  watcher: { x: 0.5, y: 0.44, size: 0.92 },
  devotee: { x: 0.5, y: 0.71, size: 0.88 },
  nightKing: { x: 0.46, y: 0.37, size: 0.47 },
  wanderer: { x: 0.55, y: 0.55, size: 0.45 },
  exploder: { x: 0.5, y: 0.5, size: 0.6 },
  duo: { x: 0.47, y: 0.5, size: 0.58 },
  'head-night-lively': { x: 0.48, y: 0.39, size: 0.59 },
  'head-night-calm': { x: 0.47, y: 0.38, size: 0.7 },
  'head-adventure-lively': { x: 0.48, y: 0.29, size: 0.48 },
  'head-adventure-calm': { x: 0.6, y: 0.25, size: 0.4 },
  'head-devoted-lively': { x: 0.45, y: 0.32, size: 0.43 },
  'head-devoted-calm': { x: 0.62, y: 0.3, size: 0.58 },
  'head-together-lively': { x: 0.48, y: 0.59, size: 0.62 },
  'head-together-calm': { x: 0.54, y: 0.38, size: 0.6 },
}
export function faceBox(sprite: Sprite) {
  const { x, y, size } = FACE[sprite]
  return { width: `${100 / size}%`, left: `${50 - (x / size) * 100}%`, top: `${50 - (y / size) * 100}%` }
}

export const IDLE_A = 1
export const IDLE_B = 2
export const WALK_A = 3
export const WALK_B = 4
export const WIND = 5
export const POP = 6
export const COOK_A = 7
export const COOK_B = 8
export const EAT = 9
export const MEAL_W: Record<Sprite, number> = {
  baby: 206 / 165,
  toddler: 240 / 168,
  'toddler-calm': 220 / 220,
  'apprentice-night': 300 / 270,
  'apprentice-adventure': 330 / 312,
  'apprentice-devoted': 278 / 206,
  'apprentice-together': 348 / 244,
  cook: 310 / 230,
  'cook-night-calm': 346 / 254,
  'cook-adventure-lively': 348 / 348,
  'cook-adventure-calm': 354 / 354,
  'cook-devoted-lively': 366 / 350,
  'cook-devoted-calm': 284 / 284,
  'cook-together-lively': 482 / 482,
  'cook-together-calm': 306 / 306,
  watcher: 200 / 140,
  devotee: 302 / 216,
  nightKing: 358 / 342,
  wanderer: 352 / 352,
  exploder: 274 / 270,
  duo: 302 / 302,
  'head-night-lively': 280 / 280,
  'head-night-calm': 300 / 242,
  'head-adventure-lively': 452 / 452,
  'head-adventure-calm': 474 / 474,
  'head-devoted-lively': 428 / 428,
  'head-devoted-calm': 330 / 330,
  'head-together-lively': 448 / 360,
  'head-together-calm': 384 / 384,
}

export const frameSrc = (sprite: Sprite, frame: number) => `/room/chef/${sprite}-${frame}.webp`

export type Prop = `dish-${Outcome}`
const PROP_PX: Record<Prop, [number, number]> = {
  'dish-plain': [75, 54],
  'dish-burnt': [75, 78],
  'dish-great': [75, 79],
}
const PX_PER_UNIT = 277 / 135
export const propSrc = (prop: Prop) => `/room/chef/${prop}.webp`

export const preload = (sprite: Sprite) => {
  for (let frame = 1; frame <= EAT; frame++) new Image().src = frameSrc(sprite, frame)
  for (const prop of Object.keys(PROP_PX) as Prop[]) new Image().src = propSrc(prop)
}

export function propBox(prop: Prop, at: { x: number; y: number }, unit: number) {
  const [w, h] = PROP_PX[prop].map((px) => (px / PX_PER_UNIT) * unit) as [number, number]
  return { left: `${at.x - w / 2}px`, top: `${at.y - h}px`, width: `${w}px`, height: `${h}px` }
}
