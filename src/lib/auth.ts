import type { Validation } from './log-input'
import { parseMemberName } from './members.ts'

export const TOKEN_BYTES = 32
const TOKEN_RE = /^[\w-]{43}$/

export const SESSION_COOKIE = 'sid'
export const SESSION_MAX_AGE_SECONDS = 365 * 24 * 60 * 60
export const INVITE_TTL_MS = 24 * 60 * 60 * 1000
export const SESSION_TOUCH_INTERVAL_MS = 60 * 60 * 1000

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function newToken(bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))) {
  if (bytes.length < TOKEN_BYTES) throw new Error(`token は${TOKEN_BYTES}バイト以上にする`)
  return toBase64Url(bytes)
}

export function isToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_RE.test(value)
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const INVITE_CODE_LENGTH = 8

export function pickInviteCode(bytes: Uint8Array): string | null {
  const size = INVITE_CODE_ALPHABET.length
  const limit = 256 - (256 % size)
  let code = ''
  for (const b of bytes) {
    if (b < limit) code += INVITE_CODE_ALPHABET[b % size]
    if (code.length === INVITE_CODE_LENGTH) return code
  }
  return null
}

export async function inviteCodeFromToken(token: string): Promise<string> {
  for (let round = 0; ; round++) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`invite-code:${round}:${token}`),
    )
    const code = pickInviteCode(new Uint8Array(digest))
    if (code) return code
  }
}

export function normalizeInviteCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const code = raw.toUpperCase().replace(/[\s-]/g, '')
  if (code.length !== INVITE_CODE_LENGTH) return null
  return [...code].every((ch) => INVITE_CODE_ALPHABET.includes(ch)) ? code : null
}

export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

export const CODE_FREE_ATTEMPTS = 5
const CODE_BASE_WAIT_MS = 30_000
const CODE_MAX_WAIT_MS = 60 * 60 * 1000
const CODE_RESET_MS = 24 * 60 * 60 * 1000

export type CodeAttempts = { failures: number; lastFailedAt: number }

export function codeAttemptWaitMs(attempts: CodeAttempts | undefined, now: number): number {
  if (!attempts || now - attempts.lastFailedAt >= CODE_RESET_MS) return 0
  if (attempts.failures < CODE_FREE_ATTEMPTS) return 0
  const wait = Math.min(
    CODE_BASE_WAIT_MS * 2 ** (attempts.failures - CODE_FREE_ATTEMPTS),
    CODE_MAX_WAIT_MS,
  )
  return Math.max(0, attempts.lastFailedAt + wait - now)
}

export function recordCodeFailure(attempts: CodeAttempts | undefined, now: number): CodeAttempts {
  const fresh = !attempts || now - attempts.lastFailedAt >= CODE_RESET_MS
  return { failures: fresh ? 1 : attempts.failures + 1, lastFailedAt: now }
}

export function codeWaitMessage(waitMs: number): string {
  const seconds = Math.ceil(waitMs / 1000)
  const label = seconds < 60 ? `${seconds}秒` : `${Math.ceil(seconds / 60)}分`
  return `コードの入力が続けて違いました。${label}ほど待ってからもう一度試してください`
}

export type InviteRow = { expiresAt: number; usedAt: number | null }

export function isInviteUsable(invite: InviteRow | undefined, now: number): boolean {
  return !!invite && invite.usedAt === null && invite.expiresAt > now
}

export function shouldTouchSession(lastUsedAt: number, now: number): boolean {
  return now - lastUsedAt >= SESSION_TOUCH_INTERVAL_MS
}

type CookieOptions = { secure: boolean }

function cookieAttributes(maxAge: number, { secure }: CookieOptions) {
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`
}

export function sessionCookie(token: string, options: CookieOptions): string {
  return `${SESSION_COOKIE}=${token}; ${cookieAttributes(SESSION_MAX_AGE_SECONDS, options)}`
}

export function clearedSessionCookie(options: CookieOptions): string {
  return `${SESSION_COOKIE}=; ${cookieAttributes(0, options)}`
}

export function parseDeviceName(raw: unknown): string | null {
  const name = typeof raw === 'string' ? raw.trim().slice(0, 30) : ''
  return name || null
}

export function guessDeviceName(userAgent: string): string {
  const rules: [RegExp, string][] = [
    [/iPhone/, 'iPhone'],
    [/iPad/, 'iPad'],
    [/Android/, 'Android'],
    [/Macintosh/, 'Mac'],
    [/Windows/, 'Windows'],
  ]
  return rules.find(([re]) => re.test(userAgent))?.[1] ?? ''
}

export type JoinAs = { kind: 'member'; memberId: string } | { kind: 'new'; name: string }

export type InviteRef = { token: string } | { code: string }

export type JoinInput = { invite: InviteRef; as: JoinAs; deviceName: string | null }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

export function parseInviteRef(raw: unknown): Validation<InviteRef> {
  if (!isRecord(raw)) return { ok: false, error: INVITE_UNUSABLE }
  if (isToken(raw.token)) return { ok: true, value: { token: raw.token } }
  const code = normalizeInviteCode(raw.code)
  if (code) return { ok: true, value: { code } }
  return { ok: false, error: INVITE_UNUSABLE }
}

export function parseJoinInput(raw: unknown): Validation<JoinInput> {
  const invite = parseInviteRef(raw)
  if (!invite.ok) return invite
  const data = raw as Record<string, unknown>
  const deviceName = parseDeviceName(data.deviceName)
  if (typeof data.memberId === 'string' && data.memberId) {
    return {
      ok: true,
      value: { invite: invite.value, as: { kind: 'member', memberId: data.memberId }, deviceName },
    }
  }
  const name = parseMemberName(data.newMemberName)
  if (!name.ok) return name
  return { ok: true, value: { invite: invite.value, as: { kind: 'new', name: name.value }, deviceName } }
}

export const INVITE_UNUSABLE = 'この招待リンクは使えません。もう一度招待してもらってください'
