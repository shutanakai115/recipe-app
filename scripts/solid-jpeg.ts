// 単色の JPEG(ベースライン、4:4:4)を作る。seed の写真用。
// 単色なら 8x8 ブロックの DCT は直流成分だけになるので、各ブロックは「直流の差分 + EOB」で書ける。
// 量子化表はすべて 1 にしてあるので、色はほぼそのまま戻る

type Rgb = [number, number, number]

// 標準の輝度 DC ハフマン表(JPEG 規格 K.3)
const DC_BITS = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0]
const DC_VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
// AC は EOB(0x00)しか使わないので、長さ1の符号1つだけの表にする
const AC_BITS = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
const AC_VALUES = [0]

function huffmanCodes(bits: number[], values: number[]) {
  const codes = new Map<number, { code: number; length: number }>()
  let code = 0
  let k = 0
  for (let length = 1; length <= 16; length++) {
    for (let i = 0; i < bits[length - 1]!; i++) codes.set(values[k++]!, { code: code++, length })
    code <<= 1
  }
  return codes
}

class BitWriter {
  bytes: number[] = []
  private acc = 0
  private count = 0

  write(value: number, length: number) {
    for (let i = length - 1; i >= 0; i--) {
      this.acc = (this.acc << 1) | ((value >> i) & 1)
      if (++this.count === 8) this.flushByte()
    }
  }

  private flushByte() {
    this.bytes.push(this.acc)
    if (this.acc === 0xff) this.bytes.push(0x00)
    this.acc = 0
    this.count = 0
  }

  finish() {
    while (this.count !== 0) this.write(1, 1)
    return this.bytes
  }
}

const u16 = (n: number) => [(n >> 8) & 0xff, n & 0xff]
const segment = (marker: number, body: number[]) => [0xff, marker, ...u16(body.length + 2), ...body]

function toYCbCr([r, g, b]: Rgb): Rgb {
  return [
    0.299 * r + 0.587 * g + 0.114 * b,
    -0.168736 * r - 0.331264 * g + 0.5 * b + 128,
    0.5 * r - 0.418688 * g - 0.081312 * b + 128,
  ]
}

export function solidJpeg(width: number, height: number, color: Rgb): Uint8Array {
  const dcCodes = huffmanCodes(DC_BITS, DC_VALUES)
  const eob = huffmanCodes(AC_BITS, AC_VALUES).get(0)!
  // 定数 v のブロックの直流成分は 8 * (v - 128)
  const dc = toYCbCr(color).map((v) => Math.round(8 * (Math.min(255, Math.max(0, v)) - 128)))

  const bits = new BitWriter()
  const blocks = Math.ceil(width / 8) * Math.ceil(height / 8)
  for (let block = 0; block < blocks; block++) {
    for (const value of dc) {
      const diff = block === 0 ? value : 0
      const magnitude = Math.abs(diff)
      const category = magnitude === 0 ? 0 : Math.floor(Math.log2(magnitude)) + 1
      const { code, length } = dcCodes.get(category)!
      bits.write(code, length)
      if (category > 0) bits.write(diff > 0 ? diff : diff + (1 << category) - 1, category)
      bits.write(eob.code, eob.length)
    }
  }

  const huffmanTable = (cls: number, counts: number[], values: number[]) => [cls, ...counts, ...values]
  return new Uint8Array([
    0xff, 0xd8,
    ...segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, ...u16(1), ...u16(1), 0, 0]),
    ...segment(0xdb, [0x00, ...Array<number>(64).fill(1)]),
    ...segment(0xc0, [8, ...u16(height), ...u16(width), 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0]),
    ...segment(0xc4, [...huffmanTable(0x00, DC_BITS, DC_VALUES), ...huffmanTable(0x10, AC_BITS, AC_VALUES)]),
    ...segment(0xda, [3, 1, 0x00, 2, 0x00, 3, 0x00, 0, 63, 0]),
    ...bits.finish(),
    0xff, 0xd9,
  ])
}
