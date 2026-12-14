import { describe, expect, test } from 'vitest'
import { installGuide } from './install'

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iphoneLine:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Line/14.19.0',
  ipadSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  android:
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}

describe('installGuide', () => {
  test('ホーム画面のアプリの中なら案内しない', () => {
    expect(installGuide(UA.iphoneSafari, true)).toBe('standalone')
  })

  test('iPhone の Safari は共有からの追加を案内する', () => {
    expect(installGuide(UA.iphoneSafari, false)).toBe('ios-safari')
  })

  test('iPhone の Chrome やアプリ内ブラウザは Safari で開き直してもらう', () => {
    expect(installGuide(UA.iphoneChrome, false)).toBe('ios-other')
    expect(installGuide(UA.iphoneLine, false)).toBe('ios-other')
  })

  test('Mac を名乗る iPad はタッチの数で見分ける', () => {
    expect(installGuide(UA.ipadSafari, false, 5)).toBe('ios-safari')
    expect(installGuide(UA.ipadSafari, false, 0)).toBe('other')
  })

  test('Android と PC', () => {
    expect(installGuide(UA.android, false)).toBe('android')
    expect(installGuide(UA.mac, false)).toBe('other')
  })
})
