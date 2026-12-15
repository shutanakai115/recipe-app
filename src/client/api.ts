import { query, revalidate } from '@solidjs/router'
import { hc } from 'hono/client'
import type { ClientResponse } from 'hono/client'
import type { SuccessStatusCode } from 'hono/utils/http-status'
import { createSignal } from 'solid-js'
import type { DishesSearch } from '~/lib/dishes'
import type { Ingredient } from '~/lib/ingredients'
import type { AppType } from '~/worker'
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

// 401 を受けたら「招待リンクから開いてください」の画面に切り替える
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

// API を呼んで、成功のときの本体を返す。失敗はどれも ApiError(画面にはその message を出す)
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

// 書き込み。オフラインなら送る前に断る(後で送る仕組みは無い)。通ったら画面の読み込みを全部やり直す。
// 書いたあとに別の画面へ移るときは、今の画面を読み直さないよう revalidate: false にする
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

// 画面の下に数秒だけ出すお知らせ。その場に書く欄の無い操作(削除など)の失敗に使う
export const [notice, setNotice] = createSignal<string | null>(null)
let noticeTimer: ReturnType<typeof setTimeout> | undefined
export function showNotice(message: string) {
  setNotice(message)
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => setNotice(null), 5000)
}

export const getMe = query(() => call(client.api.me.$get()), 'me')

export const getDishes = query(
  (search: DishesSearch) => call(client.api.dishes.$get({ query: search })),
  'dishes',
)

export const getDish = query(
  (id: string) => call(client.api.dishes[':id'].$get({ param: { id } })),
  'dish',
)

export const getDays = query(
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

// 前の日までの、状態の付いていない予定。date は画面の今日
export const getPlansToAsk = query(
  (date: string) => call(client.api.plans['to-ask'].$get({ query: { date } })),
  'plans-to-ask',
)

export const getTags = query(() => call(client.api.tags.$get()), 'tags')

export const getShopping = query(() => call(client.api.shopping.$get()), 'shopping')

export const getIngredientCatalog = query(() => call(client.api.dishes.ingredients.$get()), 'ingredient-catalog')

// リンクのレシピを読む。取れないサイト・オフラインは null(登録の邪魔をしない)
export async function importRecipe(url: string) {
  if (!navigator.onLine) return null
  const result = await call(client.api.import.$post({ json: { url } })).catch(() => null)
  return result?.recipe ?? null
}

// 材料の入力欄の文を、サーバーの LLM で名前・量・単位に分ける。オフライン・失敗・読めなかったときは null。
// dropped は文と合わなかったので外した材料の名前、leftover はその材料が書いてあったところの文
export async function readIngredientsFromText(
  text: string,
): Promise<{ ingredients: Ingredient[]; dropped: string[]; leftover: string } | null> {
  if (!navigator.onLine) return null
  const result = await call(client.api.import.ingredients.$post({ json: { text } })).catch(() => null)
  return result?.read ?? null
}

// レシピの画像の中身。取れなければ null
export async function importImage(url: string): Promise<Blob | null> {
  try {
    const res = await client.api.import.image.$post({ json: { url } })
    return res.ok ? await res.blob() : null
  } catch {
    return null
  }
}

export const getSessions = query(() => call(client.api.sessions.$get()), 'sessions')

// 招待はキャッシュしない(1回きりで、開くたびに使えるかが変わる)
export const getInvite = (token: string) => call(client.api.join.$get({ query: { t: token } }))
export const lookupInviteCode = (code: string) =>
  call(client.api.join.lookup.$post({ json: { code } }))
export type InvitePreview = Awaited<ReturnType<typeof lookupInviteCode>>

// ログアウトしたら、この端末に残した前回の内容と写真、まだ送っていない買い物の印を消す
export async function clearOfflineCaches() {
  query.clear()
  forgetMarks()
  if (!('caches' in window)) return
  await Promise.all(['api', 'photos'].map((name) => caches.delete(name).catch(() => false)))
}

export async function forgetPhotoCache(urls: string[]) {
  if (!('caches' in window)) return
  const cache = await caches.open('photos').catch(() => null)
  await Promise.all(urls.map((url) => cache?.delete(url)))
}
