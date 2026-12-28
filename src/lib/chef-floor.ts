export type Point = { x: number; y: number }
export type Box = Point & { w: number; h: number }

const SIDE_GAP = 6
const FRONT_GAP = 12

export const canStand = (feet: Point, furniture: readonly Box[], unit: number) =>
  furniture.every(
    (o) =>
      feet.x <= o.x - SIDE_GAP * unit ||
      feet.x >= o.x + o.w + SIDE_GAP * unit ||
      feet.y <= o.y + o.h - 30 * unit ||
      feet.y >= o.y + o.h + FRONT_GAP * unit,
  )
