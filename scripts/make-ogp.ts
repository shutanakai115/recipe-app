import { writeFileSync } from 'node:fs'
import opentype from 'opentype.js'
import sharp from 'sharp'

const WIDTH = 1200
const HEIGHT = 630
const INK = '#2a1d15'
const CARD = '#fffaf0'
const TOMATO = '#d9583b'
const SPRITE = 'scripts/assets/chef-full.png'
const TAGLINE = 'ふたりの献立と買いものリスト'

async function googleFont(family: string, weight: number, text: string) {
  const query = new URLSearchParams({ family: `${family}:wght@${weight}`, text })
  const css = await (await fetch(`https://fonts.googleapis.com/css2?${query}`)).text()
  const url = /url\((.+?)\)/.exec(css)?.[1]
  if (!url) throw new Error(`no font file for ${family} ${weight}`)
  return opentype.parse(await (await fetch(url)).arrayBuffer())
}

type Glyphs = { d: string; box: opentype.BoundingBox; width: number }

function shape(font: opentype.Font, text: string, size: number, x = 0): Glyphs {
  const path = font.getPath(text, x, 0, size)
  return { d: path.toPathData(2), box: path.getBoundingBox(), width: font.getAdvanceWidth(text, size) }
}

function wordmark(display: opentype.Font, size: number, centerX: number, baseline: number) {
  const u = shape(display, 'u', size)
  const w = shape(display, 'W', size, u.width)
  const a = shape(display, 'a', size, u.width + w.width)
  const kana = shape(display, 'クッキング', size * 0.8, u.width + w.width + a.width + size * 0.12)
  const right = kana.box.x2
  const shift = centerX - right / 2
  const mx = (w.box.x1 + w.box.x2) / 2
  const my = (w.box.y1 + w.box.y2) / 2
  const flipped = `rotate(180 ${mx} ${my})`
  const letters = (attrs: string) => `
    <g ${attrs}>
      <path d="${u.d}"/>
      <path d="${a.d}"/>
      <path d="${kana.d}"/>
      <g transform="${flipped}"><path d="${w.d}"/></g>
    </g>`
  const stroke = size * 0.09
  const drop = size * 0.11
  return `
    <g transform="translate(${shift} ${baseline})" stroke-linejoin="round">
      ${letters(`transform="translate(${drop} ${drop})" fill="${INK}" stroke="${INK}" stroke-width="${stroke}"`)}
      ${letters(`fill="${CARD}" stroke="${INK}" stroke-width="${stroke}" paint-order="stroke"`)}
    </g>`
}

function label(round: opentype.Font, size: number, centerX: number, top: number) {
  const text = shape(round, TAGLINE, size)
  const padX = size * 0.7
  const padY = size * 0.45
  const width = text.width + padX * 2
  const height = size + padY * 2
  const x = centerX - width / 2
  const border = 4
  const drop = 7
  return `
    <rect x="${x + drop}" y="${top + drop}" width="${width}" height="${height}" fill="${INK}"/>
    <rect x="${x}" y="${top}" width="${width}" height="${height}" fill="${CARD}" stroke="${INK}" stroke-width="${border}"/>
    <path transform="translate(${x + padX} ${top + padY + size * 0.86})" d="${text.d}" fill="${INK}"/>`
}

function sunburst(cx: number, cy: number, rays: number) {
  const reach = WIDTH
  const step = (Math.PI * 2) / rays
  const wedges = Array.from({ length: rays / 2 }, (_, i) => {
    const from = i * 2 * step
    const to = from + step
    const point = (angle: number) =>
      `${(cx + reach * Math.cos(angle)).toFixed(1)} ${(cy + reach * Math.sin(angle)).toFixed(1)}`
    return `M${cx} ${cy} L${point(from)} L${point(to)} Z`
  })
  return `<path d="${wedges.join(' ')}" fill="${INK}" fill-opacity="0.09"/>`
}

const display = await googleFont('Dela Gothic One', 400, 'uWaクッキング')
const round = await googleFont('Zen Maru Gothic', 700, TAGLINE)

const trimmed = await sharp(SPRITE).trim().toBuffer()
const chef = await sharp(trimmed).resize({ height: 432, kernel: 'lanczos3' }).png().toBuffer()
const { width: chefWidth = 0 } = await sharp(chef).metadata()

const backdrop = `
  <svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
    <rect width="${WIDTH}" height="${HEIGHT}" fill="${TOMATO}"/>
    ${sunburst(WIDTH / 2, 200, 28)}
  </svg>`

const front = `
  <svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
    ${wordmark(display, 120, WIDTH / 2, 486)}
    ${label(round, 34, WIDTH / 2, 526)}
  </svg>`

const png = await sharp(Buffer.from(backdrop))
  .composite([
    { input: chef, left: Math.round((WIDTH - chefWidth) / 2), top: 6 },
    { input: Buffer.from(front) },
  ])
  .flatten({ background: TOMATO })
  .png()
  .toBuffer()

writeFileSync('public/ogp.png', png)
console.log('public/ogp.png')
