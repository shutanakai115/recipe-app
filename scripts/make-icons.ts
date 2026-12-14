// public/ のアプリアイコン(PNG)を作る。オレンジの地に白いお皿と茶碗の簡単な絵。
// 使い方: node scripts/make-icons.ts
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

type Rgb = [number, number, number]
const ORANGE: Rgb = [214, 110, 52]
const WHITE: Rgb = [255, 250, 244]
const BROWN: Rgb = [120, 64, 36]

function pixel(x: number, y: number): Rgb {
  // 0..1 の座標で描く
  const plate = Math.hypot(x - 0.5, y - 0.56)
  if (plate < 0.3) {
    const rice = Math.hypot(x - 0.5, y - 0.5)
    if (y < 0.56 && rice < 0.17) return WHITE
    if (y >= 0.56 && plate < 0.22) return BROWN
    return plate < 0.3 && plate > 0.26 ? WHITE : ORANGE
  }
  return ORANGE
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf: Buffer) {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function png(size: number) {
  const raw = Buffer.alloc((size * 3 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel((x + 0.5) / size, (y + 0.5) / size)
      const i = y * (size * 3 + 1) + 1 + x * 3
      raw[i] = r
      raw[i + 1] = g
      raw[i + 2] = b
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 2
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

for (const [name, size] of [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
] as const) {
  writeFileSync(`public/${name}`, png(size))
  console.log(`public/${name}`)
}
