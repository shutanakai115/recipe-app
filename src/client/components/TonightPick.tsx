import { revalidate } from '@solidjs/router'
import { Show, createSignal, flush } from 'solid-js'
import { daysAgoText } from '~/lib/dates'
import { pickAnother } from '~/lib/plans'
import { client, errorMessage, send } from '../api'
import { EASE_OUT, animate, waitFor, withViewTransition } from '../motion'
import { StarsValue } from './Stars'

export type PickCandidate = {
  id: string
  name: string
  avgRating: number | null
  lastCookedOn: string | null
  count: number
}

// 「今日なに作る？」。入口は文字付きのボタン。押すとカードの山の一番上が裏返って料理が出る。
// 裏向きの間(めくっている途中)は「今日の予定にする」を押せない
export function TonightPick(props: { candidates: PickCandidate[]; today: string }) {
  const [open, setOpen] = createSignal(false)
  const [pick, setPick] = createSignal<PickCandidate | null>(null)
  const [faceUp, setFaceUp] = createSignal(false)
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  let topCard: HTMLDivElement | undefined
  let flipper: HTMLDivElement | undefined
  // めくる・払う動きの途中。signal は flush まで前の値を返すので、二重押しの判定は変数で、ボタンの表示は signal で見る
  let turning = false
  const [moving, setMoving] = createSignal(false)
  const setTurning = (value: boolean) => {
    turning = value
    setMoving(value)
  }

  const turnUp = async () => {
    if (!flipper) return
    const flip = animate(
      flipper,
      [
        { transform: 'rotateY(0deg)' },
        { transform: 'translateY(-14px) rotateY(90deg) scale(1.03)', offset: 0.5 },
        { transform: 'rotateY(180deg)' },
      ],
      { duration: 340, easing: EASE_OUT, fill: 'forwards' },
    )
    await flip?.finished.catch(() => undefined)
    setFaceUp(true)
    flush()
    flip?.cancel()
  }

  const start = async () => {
    if (turning) return
    setTurning(true)
    setError(null)
    setOpen(true)
    setFaceUp(false)
    setPick(pickAnother(props.candidates, null, Math.random))
    flush()
    await turnUp()
    setTurning(false)
  }

  // もう一回: 今のカードを横へ払い、次のカードをめくる
  const again = async () => {
    if (turning || !faceUp()) return
    setTurning(true)
    setError(null)
    const away = topCard
      ? animate(
          topCard,
          [
            { transform: 'none', opacity: 1 },
            { transform: 'translate(115%, -30px) rotate(14deg)', opacity: 0 },
          ],
          { duration: 240, easing: 'cubic-bezier(.5, 0, .9, .5)', fill: 'forwards' },
        )
      : null
    await away?.finished.catch(() => undefined)
    setFaceUp(false)
    setPick(pickAnother(props.candidates, pick()?.id ?? null, Math.random))
    flush()
    away?.cancel()
    await turnUp()
    setTurning(false)
  }

  const close = () => {
    if (turning) return
    setOpen(false)
    setPick(null)
    setFaceUp(false)
  }

  // 1回押せば今日の予定になる。カードがそのまま今日の予定の大きなカードへ移る
  const choose = async () => {
    const dish = pick()
    if (!dish || !faceUp() || turning || busy()) return
    setBusy(true)
    setError(null)
    try {
      await send(() => client.api.plans.$post({ json: { plannedOn: props.today, name: dish.name } }), {
        revalidate: false,
      })
      await withViewTransition(async () => {
        revalidate()
        await waitFor(() => document.querySelector('[data-today-plan]'))
      })
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-4" aria-label="今日なに作る？">
      <Show
        when={props.candidates.length > 0}
        fallback={
          <div class="flex flex-col gap-2">
            <p class="font-semibold">今日なに作る？</p>
            <p class="text-sm text-stone-500">
              ★4以上で2週間以上作っていない料理は、まだありません
            </p>
            <a
              href="/dishes"
              class="flex min-h-11 items-center self-start text-sm font-semibold text-brand-600"
            >
              一覧から選ぶ →
            </a>
          </div>
        }
      >
        <Show
          when={open()}
          fallback={
            <div class="flex flex-col gap-3">
              <button
                type="button"
                class="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-lg font-bold text-white active:bg-brand-700"
                onClick={() => void start()}
              >
                今日なに作る？ カードをめくる
              </button>
              <p class="text-xs text-stone-500">
                ★4以上で2週間以上作っていない{props.candidates.length}品から1つ出します
              </p>
            </div>
          }
        >
          <div class="flex items-center justify-between">
            <p class="font-semibold">今日なに作る？</p>
            <button
              type="button"
              class="min-h-11 rounded-lg px-3 text-sm text-stone-500 active:bg-stone-100"
              onClick={close}
            >
              閉じる
            </button>
          </div>
          <div class="relative mx-1 mt-2 h-44 [perspective:900px]">
            <div
              aria-hidden="true"
              class="absolute inset-x-0 top-0 h-40 translate-y-4 -rotate-2 scale-95 rounded-2xl border border-stone-200 bg-stone-100"
            />
            <div
              aria-hidden="true"
              class="absolute inset-x-0 top-0 h-40 translate-y-2 rotate-1 scale-[.97] rounded-2xl border border-stone-200 bg-stone-50"
            />
            <div ref={(el) => (topCard = el)} class="absolute inset-x-0 top-0 h-40">
              <div
                ref={(el) => (flipper = el)}
                class={[
                  'relative size-full [transform-style:preserve-3d]',
                  faceUp() ? '[transform:rotateY(180deg)]' : '',
                ]}
              >
                <div
                  aria-hidden="true"
                  class="absolute inset-0 rounded-2xl border border-stone-200 bg-[repeating-linear-gradient(45deg,var(--color-stone-100)_0_1px,white_1px_10px)] [backface-visibility:hidden]"
                />
                <div
                  aria-hidden={faceUp() ? undefined : 'true'}
                  class="absolute inset-0 flex flex-col justify-end gap-0.5 rounded-2xl border border-stone-200 bg-white p-4 [backface-visibility:hidden] [transform:rotateY(180deg)]"
                  style={{ 'view-transition-name': faceUp() ? 'today-main' : undefined }}
                >
                  <Show when={pick()}>
                    {(dish) => (
                      <>
                        <p class="text-2xl font-bold break-words" data-pick-name>
                          {dish().name}
                        </p>
                        <p class="text-sm text-stone-500">
                          <StarsValue value={dish().avgRating} /> ・ {dish().count}回
                          {dish().lastCookedOn
                            ? ` ・ ${daysAgoText(dish().lastCookedOn!, props.today)}`
                            : ''}
                        </p>
                      </>
                    )}
                  </Show>
                </div>
              </div>
            </div>
          </div>
          <Show when={error()}>{(message) => <p class="mt-2 text-sm text-red-600">{message()}</p>}</Show>
          <div class="mt-3 grid grid-cols-[1fr_1.4fr] gap-2">
            <button
              type="button"
              class="min-h-12 rounded-xl border border-stone-300 bg-white font-semibold text-stone-700 active:bg-stone-100"
              onClick={() => void again()}
            >
              もう一回
            </button>
            <button
              type="button"
              disabled={!faceUp() || moving() || busy()}
              class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
              onClick={() => void choose()}
            >
              {busy() ? '入れています…' : '今日の予定にする'}
            </button>
          </div>
        </Show>
      </Show>
    </section>
  )
}
