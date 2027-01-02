import { query, revalidate } from '@solidjs/router'
import { hc } from 'hono/client'
import type { ClientResponse } from 'hono/client'
import type { SuccessStatusCode } from 'hono/utils/http-status'
import { createSignal } from 'solid-js'
import type { DishesSearch } from '~/lib/dishes'
import { ReadLimitError } from '~/lib/read-quota'
import type { AppType } from '~/worker'
import { rememberDayStart } from './house-today'
import { forgetMarks } from './sync'

export const client = hc<AppType>('/')

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export const OFFLINE_MESSAGE = 'オフラインなので送れませんでした。つながるところでもう一度送ってください'

export const [signedOut, setSignedOut] = createSignal(false)

type OkBody<R> = R extends ClientResponse<infer T, infer S, 'json'>
  ? S extends SuccessStatusCode
    ? T
    : never
  : never

async function readError(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: unknown } | null
  return typeof body?.error === 'string' ? body.error : 'うまくいきませんでした。もう一度試してください'
}

export async function call<R extends ClientResponse<unknown, number, 'json'>>(
  request: Promise<R>,
): Promise<OkBody<R>> {
  let res: R
  try {
    res = await request
  } catch {
    throw new ApiError(0, OFFLINE_MESSAGE)
  }
  if (res.status === 401) {
    setSignedOut(true)
    throw new ApiError(401, await readError(res as unknown as Response))
  }
  if (!res.ok) throw new ApiError(res.status, await readError(res as unknown as Response))
  return (await res.json()) as OkBody<R>
}

export async function send<R extends ClientResponse<unknown, number, 'json'>>(
  request: () => Promise<R>,
  options: { revalidate?: boolean } = {},
): Promise<OkBody<R>> {
  if (!navigator.onLine) throw new ApiError(0, OFFLINE_MESSAGE)
  const result = await call(request())
  if (options.revalidate !== false) revalidate()
  return result
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'うまくいきませんでした。もう一度試してください'

export const [notice, setNotice] = createSignal<string | null>(null)
let noticeTimer: ReturnType<typeof setTimeout> | undefined
export function showNotice(message: string) {
  setNotice(message)
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => setNotice(null), 5000)
}

export const [doneNote, setDoneNote] = createSignal<string | null>(null)
let doneTimer: ReturnType<typeof setTimeout> | undefined
export function showDone(message: string) {
  setDoneNote(message)
  clearTimeout(doneTimer)
  doneTimer = setTimeout(() => setDoneNote(null), 3000)
}

const answers = new Map<string, unknown>()

function remembered<A extends unknown[], T>(fn: (...args: A) => Promise<T>, name: string) {
  const q = query(async (...args: A) => {
    const value = await fn(...args)
    answers.set(q.keyFor(...args), value)
    return value
  }, name)
  return q
}

export function lastAnswer<A extends unknown[], T>(
  q: ((...args: A) => Promise<T>) & { keyFor: (...args: A) => string },
  ...args: A
): { loadingValue: T } | undefined {
  const key = q.keyFor(...args)
  return answers.has(key) ? { loadingValue: answers.get(key) as T } : undefined
}

export const getMe = remembered(async () => {
  const me = await call(client.api.me.$get())
  rememberDayStart(me.household.dayStart)
  return me
}, 'me')

export const getDishes = query(
  (search: DishesSearch) => call(client.api.dishes.$get({ query: search })),
  'dishes',
)

export const getDish = query(
  (id: string) => call(client.api.dishes[':id'].$get({ param: { id } })),
  'dish',
)

export const getDays = remembered(
  (month: string) => call(client.api.days.$get({ query: { month } })),
  'days',
)

export const getChoices = query(
  (date: string) => call(client.api.plans.choices.$get({ query: { date } })),
  'choices',
)

export const getPlan = query(
  (id: string) => call(client.api.plans[':id'].$get({ param: { id } })),
  'plan',
)

export const getMealsToAsk = remembered(
  (date: string) => call(client.api.meals['to-ask'].$get({ query: { date } })),
  'meals-to-ask',
)

export const getMeal = query(
  (id: string) => call(client.api.meals[':id'].$get({ param: { id } })),
  'meal',
)

export const getChef = query(() => call(client.api.chef.$get()), 'chef')

export const getTags = remembered(() => call(client.api.tags.$get()), 'tags')

export const getShopping = query(() => call(client.api.shopping.$get()), 'shopping')

export const getIngredientCatalog = query(() => call(client.api.dishes.ingredients.$get()), 'ingredient-catalog')

export async function importRecipe(url: string) {
  if (!navigator.onLine) return null
  const result = await call(client.api.import.$post({ json: { url } })).catch(() => null)
  return result?.draft ?? null
}

export async function askIngredientModel(text: string): Promise<string> {
  if (!navigator.onLine) throw new ApiError(0, OFFLINE_MESSAGE)
  const res = await client.api.import.ingredients.$post({ json: { text } })
  if (res.status === 429) {
    const body = (await res.json().catch(() => null)) as { limit?: unknown } | null
    throw new ReadLimitError(body?.limit === 'day' ? 'day' : 'minute')
  }
  return (await call(Promise.resolve(res))).content
}

export async function importImage(url: string): Promise<Blob | null> {
  try {
    const res = await client.api.import.image.$post({ json: { url } })
    return res.ok ? await res.blob() : null
  } catch {
    return null
  }
}

export const getSessions = query(() => call(client.api.sessions.$get()), 'sessions')

export const getInvite = (token: string) => call(client.api.join.$get({ query: { t: token } }))
export const lookupInviteCode = (code: string) =>
  call(client.api.join.lookup.$post({ json: { code } }))
export type InvitePreview = Awaited<ReturnType<typeof lookupInviteCode>>

export async function clearOfflineCaches() {
  query.clear()
  answers.clear()
  forgetMarks()
  if (!('caches' in window)) return
  await Promise.all(['api', 'photos'].map((name) => caches.delete(name).catch(() => false)))
}

export async function forgetPhotoCache(urls: string[]) {
  if (!('caches' in window)) return
  const cache = await caches.open('photos').catch(() => null)
  await Promise.all(urls.map((url) => cache?.delete(url)))
}
