// Workers の WebCrypto は PBKDF2 の反復回数を 100000 までしか受け付けない
const ITERATIONS = 100_000
const encoder = new TextEncoder()

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function derive(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  )
  return new Uint8Array(bits)
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!
  return diff === 0
}

export async function hashPassphrase(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer> = crypto.getRandomValues(new Uint8Array(16)),
): Promise<string> {
  const hash = await derive(passphrase, salt, ITERATIONS)
  return `pbkdf2$${ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hash)}`
}

export async function verifyPassphrase(passphrase: string, stored: string): Promise<boolean> {
  const [scheme, iter, salt, hash] = stored.split('$')
  const iterations = Number(iter)
  if (scheme !== 'pbkdf2' || !salt || !hash || !Number.isInteger(iterations)) return false
  const actual = await derive(passphrase, fromBase64Url(salt), iterations)
  return equalBytes(actual, fromBase64Url(hash))
}

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message))))
}

export const SESSION_MAX_AGE_SECONDS = 180 * 24 * 60 * 60

export async function signSession(householdId: string, secret: string, now = Date.now()) {
  const expiresAt = now + SESSION_MAX_AGE_SECONDS * 1000
  const payload = `${householdId}.${expiresAt}`
  return `${payload}.${await hmac(secret, payload)}`
}

export async function verifySession(
  value: string,
  secret: string,
  now = Date.now(),
): Promise<string | null> {
  const parts = value.split('.')
  if (parts.length !== 3) return null
  const [householdId, expiresAt, signature] = parts as [string, string, string]
  const expected = await hmac(secret, `${householdId}.${expiresAt}`)
  if (!equalBytes(encoder.encode(expected), encoder.encode(signature))) return null
  if (!(Number(expiresAt) > now)) return null
  return householdId
}
