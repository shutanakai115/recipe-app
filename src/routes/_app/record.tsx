import { Link, createFileRoute, useRouter } from '@tanstack/solid-router'
import { For, Show, createMemo, createSignal, onSettled } from 'solid-js'
import { LinkBadge } from '~/components/LinkBadge'
import { LogRatings } from '~/components/LogRatings'
import { LogPhotoActions, PhotoPicker, PhotoThumb } from '~/components/Photo'
import { StarsInput } from '~/components/Stars'
import { type DishOption, getRecordData, saveLog } from '~/fns/logs'
import { formatDay, isIsoDate, localToday } from '~/lib/dates'
import { parseIngredientLines } from '~/lib/dishes'
import { type ResizedPhoto, resizePhoto, uploadLogPhoto } from '~/lib/photo-upload'

type RecordSearch = { date?: string; url?: string }

export const Route = createFileRoute('/_app/record')({
  validateSearch: (search: Record<string, unknown>): RecordSearch => ({
    ...(isIsoDate(search.date) ? { date: search.date } : {}),
    ...(typeof search.url === 'string' && search.url ? { url: search.url } : {}),
  }),
  loaderDeps: ({ search }) => ({ date: search.date }),
  loader: ({ deps }) => getRecordData({ data: deps }),
  head: () => ({ meta: [{ title: '記録 | じすいログ' }] }),
  component: RecordPage,
})

const inputClass =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

function RecordPage() {
  const search = Route.useSearch()
  const data = Route.useLoaderData()
  const navigate = Route.useNavigate()
  const router = useRouter()

  const date = () => search().date ?? ''
  const sharedUrl = createMemo(() => search().url ?? '')

  const [name, setName] = createSignal('')
  const [url, setUrl] = createSignal(() => sharedUrl())
  const [ingredients, setIngredients] = createSignal('')
  const [comment, setComment] = createSignal('')
  const [ratings, setRatings] = createSignal<Record<string, number>>({})
  const [suggestOpen, setSuggestOpen] = createSignal(false)
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const [savedName, setSavedName] = createSignal<string | null>(null)
  const [photo, setPhoto] = createSignal<{ resized: ResizedPhoto; preview: string } | null>(null)
  const [photoBusy, setPhotoBusy] = createSignal(false)
  const [photoError, setPhotoError] = createSignal<string | null>(null)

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

  // 日付の初期値は端末の今日。サーバーは端末のタイムゾーンを知らないので、表示後にここで入れる
  onSettled(() => {
    if (!search().date) {
      navigate({ search: (prev) => ({ ...prev, date: localToday() }), replace: true })
    }
  })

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

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!canSave()) return
    setSaving(true)
    setError(null)
    setPhotoError(null)
    try {
      const dishName = name().trim()
      const result = await saveLog({
        data: {
          cookedOn: date(),
          name: dishName,
          referenceUrl: url(),
          ingredients: parseIngredientLines(ingredients()),
          comment: comment(),
          ratings: Object.entries(ratings()).map(([memberId, rating]) => ({ memberId, rating })),
        },
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      const picked = photo()
      if (picked) {
        try {
          await uploadLogPhoto(result.logId, picked.resized)
        } catch {
          setPhotoError('記録は保存しました。写真は送れなかったので、下の「この日の記録」から付け直してください')
        }
      }
      clearPhoto()
      setName('')
      setUrl('')
      setIngredients('')
      setComment('')
      setRatings({})
      setSavedName(dishName)
      if (search().url) navigate({ search: { date: date() }, replace: true })
      await router.invalidate()
    } catch {
      setError('保存できませんでした。通信を確かめてもう一度試してください')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main class="px-4 pt-4">
      <h1 class="mb-4 text-xl font-bold">記録する</h1>
      <form class="flex flex-col gap-4" onSubmit={submit}>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium text-stone-600">作った日</span>
          <input
            type="date"
            required
            class={inputClass}
            value={date()}
            onInput={(e) => {
              const value = e.currentTarget.value
              if (value) navigate({ search: (prev) => ({ ...prev, date: value }), replace: true })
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
              <For each={suggestions()}>
                {(dish) => (
                  <li>
                    <button
                      type="button"
                      class="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left active:bg-stone-100"
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => pick(dish)}
                    >
                      <span class="truncate">{dish.name}</span>
                      <Show when={dish.referenceUrl}>{(u) => <LinkBadge url={u()} />}</Show>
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

        <fieldset class="flex flex-col gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2">
          <legend class="px-1 text-sm font-medium text-stone-600">★(食べた人だけ)</legend>
          <For each={activeMembers()}>
            {(member) => (
              <StarsInput
                label={member.name}
                value={ratings()[member.id]}
                onChange={(v) => setRating(member.id, v)}
              />
            )}
          </For>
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
                class="rounded-lg px-2 py-1.5 text-sm text-stone-500 active:bg-stone-100"
                onClick={clearPhoto}
              >
                やめる
              </button>
            </Show>
          </div>
          <Show when={photoError()}>{(message) => <p class="text-xs text-red-600">{message()}</p>}</Show>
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
          class="rounded-xl bg-brand-600 py-3 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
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
            <For each={data().dayLogs}>
              {(log) => (
                <li class="flex items-start gap-3 px-3 py-2.5">
                  <Show when={log.photoKey}>
                    {(key) => <PhotoThumb photoKey={key()} alt={log.dishName} />}
                  </Show>
                  <div class="min-w-0 flex-1">
                    <Link
                      to="/dishes/$id"
                      params={{ id: log.dishId }}
                      class="font-medium text-stone-900"
                    >
                      {log.dishName}
                    </Link>
                    <LogRatings ratings={log.ratings} members={data().members} />
                    <Show when={log.comment}>
                      <p class="mt-0.5 text-sm text-stone-500">{log.comment}</p>
                    </Show>
                    <LogPhotoActions logId={log.id} photoKey={log.photoKey} />
                  </div>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </section>
    </main>
  )
}
