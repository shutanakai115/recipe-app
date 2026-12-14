import { revalidate } from '@solidjs/router'
import { For, Show, createMemo, createSignal, onSettled } from 'solid-js'
import { formatDay } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import type { PlanEntry } from '~/worker/queries'
import { client, errorMessage, getMe, send } from '../api'
import { waitFor, withViewTransition } from '../motion'
import { type ResizedPhoto, resizePhoto, uploadLogPhoto } from '../photo-upload'
import { Boundary } from './Boundary'
import { PhotoPicker } from './Photo'
import { Sheet } from './Sheet'
import { StarsInput } from './Stars'

const inputClass =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

// 予定の「作った」から出る記録のシート。料理と日付は予定のもの。★だけで保存できる。
// 保存すると、シートが縮んでその日の記録のカードに入る
export function RecordSheet(props: { plan: PlanEntry; onClose: () => void }) {
  let panel: HTMLDivElement | undefined
  return (
    <Sheet
      title={`${formatDay(props.plan.plannedOn)} ${dishLabel(props.plan.dishName)}`}
      onClose={props.onClose}
      panelRef={(el) => (panel = el)}
    >
      <Boundary>
        <RecordForm plan={props.plan} panel={() => panel} onDone={props.onClose} />
      </Boundary>
    </Sheet>
  )
}

function RecordForm(props: { plan: PlanEntry; panel: () => HTMLDivElement | undefined; onDone: () => void }) {
  const me = createMemo(() => getMe())
  const activeMembers = createMemo(() => me().members.filter((m) => !m.archived))
  // 作った人の初期値はこの端末の人。外したメンバーなら空から選ぶ
  const deviceCook = () => {
    const id = me().session.memberId
    return activeMembers().some((m) => m.id === id) ? id : null
  }
  const [ratings, setRatings] = createSignal<Record<string, number>>({})
  const [cooks, setCooks] = createSignal<string[]>(() => (deviceCook() ? [deviceCook()!] : []))
  const [comment, setComment] = createSignal('')
  const [photo, setPhoto] = createSignal<{ resized: ResizedPhoto; preview: string } | null>(null)
  const [photoBusy, setPhotoBusy] = createSignal(false)
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const clearPhoto = () => {
    const current = photo()
    if (current) URL.revokeObjectURL(current.preview)
    setPhoto(null)
  }
  onSettled(() => () => clearPhoto())

  const pickPhoto = async (file: File) => {
    setPhotoBusy(true)
    setError(null)
    try {
      const resized = await resizePhoto(file)
      clearPhoto()
      setPhoto({ resized, preview: URL.createObjectURL(resized.thumb) })
    } catch {
      setError('この画像は読めませんでした')
    } finally {
      setPhotoBusy(false)
    }
  }

  const setRating = (memberId: string, value: number | undefined) =>
    setRatings((prev) => {
      const next = { ...prev }
      if (value === undefined) delete next[memberId]
      else next[memberId] = value
      return next
    })

  const toggleCook = (memberId: string) =>
    setCooks((prev) => (prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]))

  const canSave = () => Object.keys(ratings()).length > 0 && !saving() && !photoBusy()

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!canSave()) return
    setSaving(true)
    setError(null)
    try {
      const active = new Set(activeMembers().map((m) => m.id))
      const result = await send(
        () =>
          client.api.logs.$post({
            json: {
              planId: props.plan.id,
              comment: comment(),
              ratings: Object.entries(ratings()).map(([memberId, rating]) => ({ memberId, rating })),
              cooks: cooks().filter((id) => active.has(id)),
            },
          }),
        { revalidate: false },
      )
      const picked = photo()
      if (picked) {
        await uploadLogPhoto(result.logId, picked.resized, null).catch(() =>
          setError('記録は保存しました。写真は送れなかったので、記録のカードから付け直してください'),
        )
      }
      // シートが縮んで、その日の記録のカードに入る
      const panel = props.panel()
      if (panel) panel.style.viewTransitionName = 'record-card'
      await withViewTransition(async () => {
        if (panel) panel.style.viewTransitionName = ''
        props.onDone()
        revalidate()
        const card = await waitFor(() => document.querySelector<HTMLElement>(`[data-log-id="${result.logId}"]`))
        if (card) card.style.viewTransitionName = 'record-card'
      })
      document.querySelector<HTMLElement>(`[data-log-id="${result.logId}"]`)?.style.removeProperty('view-transition-name')
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  return (
    <form class="flex flex-col gap-4" onSubmit={submit}>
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
      </div>

      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">コメント</span>
        <textarea rows={2} class={inputClass} value={comment()} onInput={(e) => setComment(e.currentTarget.value)} />
      </label>

      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>

      <button
        type="submit"
        disabled={!canSave()}
        class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
      >
        {saving() ? '保存中…' : '記録する'}
      </button>
    </form>
  )
}
