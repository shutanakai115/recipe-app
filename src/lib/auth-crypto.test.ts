import { describe, expect, test } from 'vitest'
import { hashPassphrase, signSession, verifyPassphrase, verifySession } from './auth-crypto'

describe('passphrase', () => {
  test('同じ合言葉は通り、違う合言葉は通らない', async () => {
    const stored = await hashPassphrase('demo')
    expect(stored).toMatch(/^pbkdf2\$100000\$[\w-]+\$[\w-]+$/)
    expect(await verifyPassphrase('demo', stored)).toBe(true)
    expect(await verifyPassphrase('demo2', stored)).toBe(false)
  })

  test('壊れた保存値は通さない', async () => {
    expect(await verifyPassphrase('demo', 'plain$demo')).toBe(false)
  })
})

describe('session cookie', () => {
  const secret = 'test-secret'

  test('署名した household id を取り出せる', async () => {
    const value = await signSession('hh_1', secret, 0)
    expect(await verifySession(value, secret, 1000)).toBe('hh_1')
  })

  test('期限切れ・改ざん・別の鍵は null', async () => {
    const value = await signSession('hh_1', secret, 0)
    const [, expiresAt, sig] = value.split('.')
    expect(await verifySession(value, secret, Number(expiresAt) + 1)).toBeNull()
    expect(await verifySession(`hh_2.${expiresAt}.${sig}`, secret, 0)).toBeNull()
    expect(await verifySession(value, 'other-secret', 0)).toBeNull()
    expect(await verifySession('garbage', secret, 0)).toBeNull()
  })
})
