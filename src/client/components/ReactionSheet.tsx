import { Show, createMemo, createSignal } from 'solid-js'
import { COMMENT_MAX } from '~/lib/log-input'
import type { LogEntry } from '~/worker/queries'
import { client, errorMessage, getMe, getTags, send } from '../api'
import { Boundary } from './Boundary'
import { LogReactions } from './LogReactions'
import { Sheet } from './Sheet'
import { TagPicker } from './Tags'

const inputClass =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

// 自分の反応(反応のタグといくつでも、コメント)。入れるのはこの端末の人の分だけ
export function ReactionFields(props: {
  tagIds: string[]
  onTags: (ids: string[]) => void
  comment: string
  onComment: (text: string) => void
  who: string
  // コメント欄の見出し。省くと「<who>のコメント」
  commentLabel?: string
}) {
  return (
    <>
      <TagPicker kind="reaction" multiple selected={props.tagIds} onChange={props.onTags} label={`${props.who}の反応`} />
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">{props.commentLabel ?? `${props.who}のコメント`}</span>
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
