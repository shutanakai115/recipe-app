import { describe, expect, test } from 'vitest'
import {
  checkJpeg,
  fitWithin,
  newPhotoKey,
  parsePhotoPath,
  photoObjectKeys,
  photoUrl,
} from './photos'

describe('写真のキーと URL', () => {
  const key = newPhotoKey('hh_1', 'log-1', 'abc')

  test('キーに家 id を含め、本体とサムネイルは同じキーの下に置く', () => {
    expect(key).toBe('hh_1/log-1/abc')
    expect(photoObjectKeys(key)).toEqual(['hh_1/log-1/abc/full.jpg', 'hh_1/log-1/abc/thumb.jpg'])
    expect(photoUrl(key, 'thumb')).toBe('/photos/hh_1/log-1/abc/thumb.jpg')
  })

  test('配信のパスから家 id を読む', () => {
    expect(parsePhotoPath('hh_1/log-1/abc/full.jpg')).toEqual({
      householdId: 'hh_1',
      objectKey: 'hh_1/log-1/abc/full.jpg',
    })
  })

  test('形の違うパスは読まない', () => {
    expect(parsePhotoPath('hh_1/log-1/abc/other.jpg')).toBeNull()
    expect(parsePhotoPath('hh_1/../hh_2/abc/full.jpg')).toBeNull()
    expect(parsePhotoPath('hh_1/log-1/full.jpg')).toBeNull()
    expect(parsePhotoPath('')).toBeNull()
  })
})

describe('fitWithin', () => {
  test('長辺を収める(横長・縦長)', () => {
    expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3024, 4032, 320)).toEqual({ width: 240, height: 320 })
  })

  test('小さい画像は拡大しない', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
})

describe('checkJpeg', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])

  test('JPEG の頭で始まり、上限以下なら通す', () => {
    expect(checkJpeg(jpeg, 10).ok).toBe(true)
  })

  test('JPEG でない・大きすぎるものは弾く', () => {
    expect(checkJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 10).ok).toBe(false)
    expect(checkJpeg(jpeg, 5).ok).toBe(false)
  })
})
