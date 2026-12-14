import { revalidate, useSearchParams } from '@solidjs/router'
import { For, Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'
import { formatDay, isIsoDate, localToday } from '~/lib/dates'
import { parseIngredientLines } from '~/lib/dishes'
import type { DishOption } from '~/worker/routes/logs'
import { client, errorMessage, getMe, getPlan, getRecord, send } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { LinkBadge } from '../components/LinkBadge'
import { LogCooks, LogRatings } from '../components/LogRatings'
import { LogPhotoActions, PhotoPicker, PhotoThumb } from '../components/Photo'
import { StarsInput } from '../components/Stars'
import { waitFor, withViewTransition } from '../motion'
import { type ResizedPhoto, resizePhoto, uploadLogPhoto } from '../photo-upload'

const inputClass =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

export function RecordPage() {
  const [params, setParams] = useSearchParams()
  const date = createMemo(() => (isIsoDate(params.date) ? params.date : ''))
  const sharedUrl = createMemo(() => (typeof params.url === 'string' ? params.url : ''))
  // 予定の「作った」から開いたときの予定
  const planId = createMemo(() => (typeof params.plan === 'string' ? params.plan : ''))
  const plan = createMemo(() => (planId() ? getPlan(planId()).then((r) => r.plan) : null))
  const data = createMemo(() => getRecord(date() || undefined))
  const me = createMemo(() => getMe())
  // 作った人の初期値はこの端末の人。外したメンバーなら空から選ぶ
  const deviceCook = createMemo(() => {
    const id = me().session.memberId
    return me().members.some((m) => m.id === id && !m.archived) ? id : null
  })

  const [name, setName] = createSignal('')
  const [url, setUrl] = createSignal(() => sharedUrl())
  const [ingredients, setIngredients] = createSignal('')
  const [comment, setComment] = createSignal('')
  const [ratings, setRatings] = createSignal<Record<string, number>>({})
  const [cooks, setCooks] = createSignal<string[]>(() => (deviceCook() ? [deviceCook()!] : []))
  const [suggestOpen, setSuggestOpen] = createSignal(false)
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const [savedName, setSavedName] = createSignal<string | null>(null)
  const [photo, setPhoto] = createSignal<{ resized: ResizedPhoto; preview: string } | null>(null)
  const [photoBusy, setPhotoBusy] = createSignal(false)
  const [photoError, setPhotoError] = createSignal<string | null>(null)
  let form: HTMLFormElement | undefined

  const clearPhoto = () => {
    const current = photo()
    if (current) URL.revokeObjectURL(current.preview)
    setPhoto(null)
  }

  onSettled(() => () => clearPhoto())

  // 選んだ時点で縮小しておき、保存のあとに記録へ付ける
  const pickPhoto = async (file: File) => {
    setPhotoBusy(true)
    setPhotoError(null)
    try {
      const resized = await resizePhoto(file)
      clearPhoto()
      setPhoto({ resized, preview: URL.createObjectURL(resized.thumb) })
    } catch {
      setPhotoError('この画像は読めませんでした')
    } finally {
      setPhotoBusy(false)
    }
  }

  // 日付の初期値は、予定から開いたらその予定の日、そうでなければ端末の今日
  createEffect(
    () => ({ date: params.date, plannedOn: plan()?.plannedOn }),
    ({ date, plannedOn }) => {
      if (!isIsoDate(date)) setParams({ date: plannedOn ?? localToday() }, { replace: true })
    },
  )

  // 予定から開いたら、料理名・リンク・材料を入れておく。読み直しで同じ予定が届いても入れ直さない
  let prefilledPlan: string | null = null
  createEffect(
    () => plan(),
    (p) => {
      if (!p || prefilledPlan === p.id) return
      prefilledPlan = p.id
      setName(p.dishName)
      setUrl(p.referenceUrl ?? '')
      setIngredients(p.ingredients.join('\n'))
    },
  )

  const suggestions = createMemo(() => {
    const q = name().trim().toLowerCase()
    if (!q) return []
    return data()
      .dishes.filter((d) => d.name.toLowerCase().includes(q) && d.name !== name().trim())
      .slice(0, 6)
  })
  const existing = createMemo(() => data().dishes.some((d) => d.name === name().trim()))
  const activeMembers = createMemo(() => data().members.filter((m) => !m.archived))
  const ratingCount = () => Object.keys(ratings()).length
  const canSave = () =>
    !!date() && !!name().trim() && ratingCount() > 0 && !saving() && !photoBusy()

  const pick = (dish: DishOption) => {
    setName(dish.name)
    setUrl(dish.referenceUrl ?? '')
    setIngredients(dish.ingredients.join('\n'))
    setSuggestOpen(false)
  }

  const setRating = (memberId: string, value: number | undefined) => {
    setRatings((prev) => {
      const next = { ...prev }
      if (value === undefined) delete next[memberId]
      else next[memberId] = value
      return next
    })
  }

  const toggleCook = (memberId: string) =>
    setCooks((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    )

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!canSave()) return
    setSaving(true)
    setError(null)
    setPhotoError(null)
    try {
      const dishName = name().trim()
      const active = new Set(activeMembers().map((m) => m.id))
      const result = await send(
        () =>
          client.api.logs.$post({
            json: {
              cookedOn: date(),
              name: dishName,
              referenceUrl: url(),
              ingredients: parseIngredientLines(ingredients()),
              comment: comment(),
              ratings: Object.entries(ratings()).map(([memberId, rating]) => ({ memberId, rating })),
              cooks: cooks().filter((id) => active.has(id)),
              ...(planId() ? { planId: planId() } : {}),
            },
          }),
        { revalidate: false },
      )
      const picked = photo()
      if (picked) {
        try {
          await uploadLogPhoto(result.logId, picked.resized, null)
        } catch {
          setPhotoError(
            '記録は保存しました。写真は送れなかったので、下の「この日の記録」から付け直してください',
          )
        }
      }
      // 入力のカードが縮んで「この日の記録」の新しい行に入る。日付と作った人は残して、続けて次の料理を入れられるようにする。
      // 動きが終わるまで saving のままにして、空になった入力カードの保存ボタンを連打できないようにする
      if (form) form.style.viewTransitionName = 'record-card'
      await withViewTransition(async () => {
        if (form) form.style.viewTransitionName = ''
        clearPhoto()
        setName('')
        setUrl('')
        setIngredients('')
        setComment('')
        setRatings({})
        setSavedName(dishName)
        if (params.url || params.plan) setParams({ url: undefined, plan: undefined }, { replace: true })
        revalidate()
        const row = await waitFor(() =>
          document.querySelector<HTMLElement>(`[data-log-id="${result.logId}"]`),
        )
        if (row) row.style.viewTransitionName = 'record-card'
      })
      document
        .querySelector<HTMLElement>(`[data-log-id="${result.logId}"]`)
        ?.style.removeProperty('view-transition-name')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <main class="px-4 pt-4">
      <Title text="記録" />
      <h1 class="mb-4 text-xl font-bold">記録する</h1>
      <Boundary>
        <Show when={plan()?.cookLogId}>
          <p class="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            この予定はもう記録してあります。保存すると、もう1件の記録になります
          </p>
        </Show>
        <form ref={(el) => (form = el)} class="flex flex-col gap-4" onSubmit={submit}>
          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium text-stone-600">作った日</span>
            <input
              type="date"
              required
              class={inputClass}
              value={date()}
              onInput={(e) => {
                const value = e.currentTarget.value
                if (value) setParams({ date: value }, { replace: true })
              }}
            />
          </label>

          <div class="relative flex flex-col gap-1">
            <label for="dish-name" class="text-sm font-medium text-stone-600">
              料理名
            </label>
            <input
              id="dish-name"
              required
              autocomplete="off"
              placeholder="例: 麻婆豆腐"
              class={inputClass}
              value={name()}
              onInput={(e) => {
                setName(e.currentTarget.value)
                setSuggestOpen(true)
                setSavedName(null)
              }}
              onFocus={() => setSuggestOpen(true)}
              onBlur={() => setSuggestOpen(false)}
            />
            <Show when={existing()}>
              <p class="text-xs text-stone-500">前に作った料理に記録を足します</p>
            </Show>
            <Show when={suggestOpen() && suggestions().length > 0}>
              <ul class="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-lg">
                <For keyed={(item) => item.id} each={suggestions()}>
                  {(dish) => (
                    <li>
                      <button
                        type="button"
                        class="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2.5 text-left active:bg-stone-100"
                        onPointerDown={(e) => e.preventDefault()}
                        onClick={() => pick(dish())}
                      >
                        <span class="truncate">{dish().name}</span>
                        <Show when={dish().referenceUrl}>{(u) => <LinkBadge url={u()} />}</Show>
                      </button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </div>

          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium text-stone-600">参考リンク</span>
            <input
              type="url"
              inputmode="url"
              placeholder="https://"
              class={inputClass}
              value={url()}
              onInput={(e) => setUrl(e.currentTarget.value)}
            />
          </label>

          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium text-stone-600">材料(1行に1つ)</span>
            <textarea
              rows={4}
              class={inputClass}
              value={ingredients()}
              onInput={(e) => setIngredients(e.currentTarget.value)}
            />
          </label>

          <fieldset class="flex flex-col rounded-xl border border-stone-200 bg-white px-3 py-1">
            <legend class="px-1 text-sm font-medium text-stone-600">★(食べた人だけ)</legend>
            <For keyed={(item) => item.id} each={activeMembers()}>
              {(member) => (
                <StarsInput
                  label={member().name}
                  value={ratings()[member().id]}
                  onChange={(v) => setRating(member().id, v)}
                />
              )}
            </For>
          </fieldset>

          <fieldset class="flex flex-col gap-1">
            <legend class="mb-1 text-sm font-medium text-stone-600">作った人</legend>
            <div class="flex flex-wrap gap-2">
              <For keyed={(item) => item.id} each={activeMembers()}>
                {(member) => (
                  <button
                    type="button"
                    aria-pressed={cooks().includes(member().id) ? 'true' : 'false'}
                    class={[
                      'min-h-11 rounded-full border px-4 text-sm',
                      cooks().includes(member().id)
                        ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700'
                        : 'border-stone-300 bg-white text-stone-600',
                    ]}
                    onClick={() => toggleCook(member().id)}
                  >
                    {cooks().includes(member().id) ? '✓ ' : ''}
                    {member().name}
                  </button>
                )}
              </For>
            </div>
            <Show when={cooks().length === 0}>
              <p class="text-xs text-stone-400">選ばなくても保存できます</p>
            </Show>
          </fieldset>

          <div class="flex flex-col gap-1">
            <span class="text-sm font-medium text-stone-600">写真</span>
            <div class="flex items-center gap-2">
              <Show when={photo()}>
                {(p) => <img src={p().preview} alt="" class="size-16 rounded-lg object-cover" />}
              </Show>
              <PhotoPicker
                label={photoBusy() ? '縮小しています…' : photo() ? '選び直す' : '＋ 写真を選ぶ'}
                disabled={photoBusy() || saving()}
                onPick={pickPhoto}
              />
              <Show when={photo() && !saving()}>
                <button
                  type="button"
                  class="min-h-11 rounded-lg px-2 text-sm text-stone-500 active:bg-stone-100"
                  onClick={clearPhoto}
                >
                  やめる
                </button>
              </Show>
            </div>
            <Show when={photoError()}>
              {(message) => <p class="text-xs text-red-600">{message()}</p>}
            </Show>
          </div>

          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium text-stone-600">コメント</span>
            <textarea
              rows={2}
              class={inputClass}
              value={comment()}
              onInput={(e) => setComment(e.currentTarget.value)}
            />
          </label>

          <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
          <Show when={savedName()}>
            {(saved) => <p class="text-sm text-emerald-700">「{saved()}」を記録しました</p>}
          </Show>

          <button
            type="submit"
            disabled={!canSave()}
            class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
          >
            {saving() ? '保存中…' : '保存する'}
          </button>
        </form>

        <section class="mt-8">
          <h2 class="mb-2 text-sm font-semibold text-stone-600">
            この日の記録{date() ? `(${formatDay(date())})` : ''}
          </h2>
          <Show
            when={data().dayLogs.length > 0}
            fallback={<p class="text-sm text-stone-400">まだありません</p>}
          >
            <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
              <For keyed={(item) => item.id} each={data().dayLogs}>
                {(log) => (
                  <li class="flex items-start gap-3 bg-white px-3 py-2.5" data-log-id={log().id}>
                    <Show when={log().photoKey}>
                      {(key) => <PhotoThumb photoKey={key()} alt={log().dishName} />}
                    </Show>
                    <div class="min-w-0 flex-1">
                      <a
                        href={`/dishes/${encodeURIComponent(log().dishId)}`}
                        class="font-medium text-stone-900"
                      >
                        {log().dishName}
                      </a>
                      <LogRatings ratings={log().ratings} members={data().members} />
                      <LogCooks cooks={log().cooks} members={data().members} />
                      <Show when={log().comment}>
                        <p class="mt-0.5 text-sm text-stone-500">{log().comment}</p>
                      </Show>
                      <LogPhotoActions logId={log().id} photoKey={log().photoKey} />
                    </div>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </section>
      </Boundary>
    </main>
  )
}
