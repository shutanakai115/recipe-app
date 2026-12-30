import { writeFileSync } from 'node:fs'
import sharp from 'sharp'

const SPRITE = 'scripts/assets/chef-face.png'
const HEAD = { x: 512, y: 512, width: 1024 }
const BACKGROUND = '#d9583b'

type Shot = { size: number; headWidth: number; headY: number; corner: number }

async function chefFace({ size, headWidth, headY, corner }: Shot) {
  const scale = (headWidth * size) / HEAD.width
  const { width = 0 } = await sharp(SPRITE).metadata()
  const padded = await sharp(SPRITE)
    .resize({ width: Math.round(width * scale), kernel: 'lanczos3' })
    .extend({ top: size, bottom: size, left: size, right: size, background: '#0000' })
    .png()
    .toBuffer()
  const sprite = await sharp(padded)
    .extract({
      left: Math.round(HEAD.x * scale - size / 2 + size),
      top: Math.round(HEAD.y * scale - headY * size + size),
      width: size,
      height: size,
    })
    .png()
    .toBuffer()
  const r = corner * size
  const card = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" fill="${BACKGROUND}"/></svg>`,
  )
  const face = sharp(card).composite([{ input: sprite }])
  if (corner === 0) return face.flatten({ background: BACKGROUND }).png().toBuffer()
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}"/></svg>`,
  )
  const flat = await face.png().toBuffer()
  return sharp(flat).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
}

function ico(images: { size: number; png: Buffer }[]) {
  const header = Buffer.alloc(6 + 16 * images.length)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length
  images.forEach(({ size, png }, i) => {
    const entry = 6 + 16 * i
    header[entry] = size
    header[entry + 1] = size
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(png.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += png.length
  })
  return Buffer.concat([header, ...images.map((image) => image.png)])
}

const ANY = { headWidth: 0.92, headY: 0.5, corner: 0.22 }
const MASKABLE = { headWidth: 0.74, headY: 0.52, corner: 0 }
const FAVICON = { headWidth: 1.05, headY: 0.48, corner: 0.18 }

const files: [string, Shot][] = [
  ['icon-192.png', { size: 192, ...ANY }],
  ['icon-512.png', { size: 512, ...ANY }],
  ['icon-maskable-192.png', { size: 192, ...MASKABLE }],
  ['icon-maskable-512.png', { size: 512, ...MASKABLE }],
  ['apple-touch-icon.png', { size: 180, ...ANY, corner: 0 }],
]
for (const [name, shot] of files) {
  writeFileSync(`public/${name}`, await chefFace(shot))
  console.log(`public/${name}`)
}

const favicons = await Promise.all(
  [16, 32, 48].map(async (size) => ({ size, png: await chefFace({ size, ...FAVICON }) })),
)
writeFileSync('public/favicon.ico', ico(favicons))
console.log('public/favicon.ico')
