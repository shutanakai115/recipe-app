import { revalidate } from '@solidjs/router'
import { For, Show, createMemo, createSignal, onSettled } from 'solid-js'
import { COMMENT_MAX } from '~/lib/log-input'
import type { LogEntry, PlanEntry } from '~/worker/queries'
import { client, errorMessage, getMe, getTags, send } from '../api'
import { waitFor, withViewTransition } from '../motion'
import { type ResizedPhoto, resizePhoto, uploadLogPhoto } from '../photo-upload'
import { Boundary } from './Boundary'
import { Icon } from './Icon'
import { LogReactions } from './LogReactions'
import { PhotoPicker } from './Photo'
import { Sheet } from './Sheet'
import { TagPicker } from './Tags'

const inputClass =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

// 何の記録を作るか。予定どおり作った(予定の料理)か、別の料理を作った(一覧の料理か、新しい名前で料理も足す)
export type NewLogTarget = { outcome: 'cooked' } | { outcome: 'other'; dishId: string } | { outcome: 'other'; name: string }

// 自分の反応(反応のタグといくつでも、コメント)。入れるのはこの端末の人の分だけ
function ReactionFields(props: {
  tagIds: string[]
  onTags: (ids: string[]) => void
  comment: string
  onComment: (text: string) => void
  who: string
}) {
  return (
    <>
      <TagPicker kind="reaction" multiple selected={props.tagIds} onChange={props.onTags} label={`${props.who}の反応`} />
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">{props.who}のコメント</span>
        <textarea
          rows={2}
          maxlength={COMMENT_MAX}
          class={inputClass}
          value={props.comment}
          onInput={(e) => props.onComment(e.currentTarget.value)}
        />
      </label>
    </>
  )
}

// 状態を付けて記録を作るシート(予定どおり作った・別の料理を作った)。料理と日付は予定のもの。
// 反応もコメントも空のまま保存できる。保存すると、シートが縮んでその日の記録のカードに入る
export function RecordSheet(props: { plan: PlanEntry; target: NewLogTarget; title: string; onClose: () => void }) {
  let panel: HTMLDivElement | undefined
  return (
    <Sheet title={props.title} onClose={props.onClose} panelRef={(el) => (panel = el)}>
      <Boundary>
        <RecordForm plan={props.plan} target={props.target} panel={() => panel} onDone={props.onClose} />
      </Boundary>
    </Sheet>
  )
}

export function RecordForm(props: {
  plan: PlanEntry
  target: NewLogTarget
  panel: () => HTMLDivElement | undefined
  onDone: () => void
}) {
  const me = createMemo(() => getMe())
  const activeMembers = createMemo(() => me().members.filter((m) => !m.archived))
  const self = () => me().members.find((m) => m.id === me().session.memberId)
  // 作った人の初期値はこの端末の人。外したメンバーなら空から選ぶ
  const deviceCook = () => {
    const id = me().session.memberId
    return activeMembers().some((m) => m.id === id) ? id : null
  }
  const [tagIds, setTagIds] = createSignal<string[]>([])
  const [comment, setComment] = createSignal('')
  const [cooks, setCooks] = createSignal<string[]>(() => (deviceCook() ? [deviceCook()!] : []))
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

  const toggleCook = (memberId: string) =>
    setCooks((prev) => (prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]))

  const canSave = () => !saving() && !photoBusy()

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!canSave()) return
    setSaving(true)
    setError(null)
    try {
      const active = new Set(activeMembers().map((m) => m.id))
      const result = await send(
        () =>
          client.api.plans[':id'].outcome.$post({
            param: { id: props.plan.id },
            json: {
              ...props.target,
              reaction: { tagIds: tagIds(), comment: comment() },
              cooks: cooks().filter((id) => active.has(id)),
            },
          }),
        { revalidate: false },
      )
      const logId = result.logId
      const picked = photo()
      if (picked && logId) {
        await uploadLogPhoto(logId, picked.resized, null).catch(() =>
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
        const card = await waitFor(() => document.querySelector<HTMLElement>(`[data-log-id="${logId}"]`))
        if (card) card.style.viewTransitionName = 'record-card'
      })
      document.querySelector<HTMLElement>(`[data-log-id="${logId}"]`)?.style.removeProperty('view-transition-name')
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  return (
    <form class="flex flex-col gap-4" onSubmit={submit}>
      <ReactionFields
        who={self()?.name ?? 'あなた'}
        tagIds={tagIds()}
        onTags={setTagIds}
        comment={comment()}
        onComment={setComment}
      />

      <fieldset class="flex flex-col gap-1">
        <legend class="mb-1 text-sm font-medium text-stone-600">作った人</legend>
        <div class="flex flex-wrap gap-2">
          <For keyed={(item) => item.id} each={activeMembers()}>
            {(member) => (
              <button
                type="button"
                aria-pressed={cooks().includes(member().id) ? 'true' : 'false'}
                class={[
                  'flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm',
                  cooks().includes(member().id)
                    ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700'
                    : 'border-stone-300 bg-white text-stone-600',
                ]}
                onClick={() => toggleCook(member().id)}
              >
                <Show when={cooks().includes(member().id)}>
                  <Icon name="check" class="size-4" />
                </Show>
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
            label={photoBusy() ? '縮小しています…' : photo() ? '選び直す' : '写真を選ぶ'}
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

      <p class="text-xs text-stone-500">もう一人の反応は、その人の端末の記録のカードから付けます</p>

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

// もう記録してある料理に、この端末の人の反応を付ける・直す。相手の反応は見るだけ
export function MyReactionSheet(props: { log: LogEntry; title: string; onClose: () => void }) {
  return (
    <Sheet title={props.title} onClose={props.onClose}>
      <Boundary>
        <MyReactionForm log={props.log} onDone={props.onClose} />
      </Boundary>
    </Sheet>
  )
}

function MyReactionForm(props: { log: LogEntry; onDone: () => void }) {
  const me = createMemo(() => getMe())
  const tags = createMemo(() => getTags())
  const myId = () => me().session.memberId
  const self = () => me().members.find((m) => m.id === myId())
  const others = () => ({
    ...props.log,
    comment: null,
    reactions: props.log.reactions.filter((r) => r.memberId !== myId()),
    comments: props.log.comments.filter((c) => c.memberId !== myId()),
  })
  const [tagIds, setTagIds] = createSignal<string[]>(() =>
    props.log.reactions.filter((r) => r.memberId === myId()).map((r) => r.tagId),
  )
  const [comment, setComment] = createSignal(() => props.log.comments.find((c) => c.memberId === myId())?.comment ?? '')
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving()) return
    setSaving(true)
    setError(null)
    try {
      await send(() =>
        client.api.logs[':id'].reaction.$put({
          param: { id: props.log.id },
          json: { tagIds: tagIds(), comment: comment() },
        }),
      )
      props.onDone()
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  return (
    <form class="flex flex-col gap-4" onSubmit={submit}>
      <Show when={others().reactions.length + others().comments.length > 0}>
        <section class="rounded-xl border border-stone-200 bg-white px-3 py-2" aria-label="ほかの人の反応">
          <LogReactions log={others()} members={me().members} tags={tags().tags} />
        </section>
      </Show>
      <ReactionFields
        who={self()?.name ?? 'あなた'}
        tagIds={tagIds()}
        onTags={setTagIds}
        comment={comment()}
        onComment={setComment}
      />
      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
      <button
        type="submit"
        disabled={saving()}
        class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
      >
        {saving() ? '保存中…' : '保存する'}
      </button>
    </form>
  )
}
