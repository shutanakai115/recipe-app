import { env } from 'cloudflare:workers'
import { redirect } from '@tanstack/solid-router'
import { getCookie } from '@tanstack/solid-start/server'
import { SESSION_MAX_AGE_SECONDS, signSession, verifySession } from '~/lib/auth-crypto'

const COOKIE = 'hh'

function cookieAttributes(maxAge: number) {
  const secure = import.meta.env.PROD ? '; Secure' : ''
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

export async function sessionCookie(householdId: string) {
  const value = await signSession(householdId, env.SESSION_SECRET)
  return `${COOKIE}=${value}; ${cookieAttributes(SESSION_MAX_AGE_SECONDS)}`
}

export function clearedSessionCookie() {
  return `${COOKIE}=; ${cookieAttributes(0)}`
}

export async function currentHouseholdId(): Promise<string | null> {
  const value = getCookie(COOKIE)
  if (!value) return null
  return verifySession(value, env.SESSION_SECRET)
}

export async function requireHousehold(): Promise<string> {
  const householdId = await currentHouseholdId()
  if (!householdId) throw redirect({ to: '/login' })
  return householdId
}
