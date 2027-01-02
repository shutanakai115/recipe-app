import { For, Show, createMemo, createSignal } from 'solid-js'
import { agoLabel, formatDay } from '~/lib/dates'
import { MAX_MEMBERS, isOwner } from '~/lib/members'
import { TAG_KINDS, TAG_KIND_LABELS, canDeleteTag } from '~/lib/tags'
import { DAY_START_HOURS } from '~/lib/today'
import type { Member } from '~/worker/queries'
import { houseToday, rememberDayStart } from '../house-today'
import {
  client,
  clearOfflineCaches,
  errorMessage,
  getMe,
  getSessions,
  getTags,
  send,
  setSignedOut,
} from '../api'
import { Boundary, Title } from '../components/Boundary'
import { ConfirmButton } from '../components/ConfirmButton'
import { CopyButton, InviteCode, QrCode } from '../components/Invite'
import { TagChip } from '../components/Tags'

const inputClass =
  'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

const japanDay = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(ms)

type Message = { ok: boolean; text: string } | null

function useRunner() {
  const [message, setMessage] = createSignal<Message>(null)
  const [busy, setBusy] = createSignal(false)
  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true)
    setMessage(null)
    try {
      await action()
      setMessage({ ok: true, text: done })
      return true
    } catch (e) {
      setMessage({ ok: false, text: errorMessage(e) })
      return false
    } finally {
      setBusy(false)
    }
  }
  return { message, busy, run }
}

function StatusLine(props: { message: Message }) {
  return (
    <Show when={props.message}>
      {(m) => (
        <p role="status" class={['text-sm', m().ok ? 'text-emerald-700' : 'text-red-600']}>
          {m().text}
        </p>
      )}
    </Show>
  )
}

export function SettingsPage() {
  const me = createMemo(() => getMe())
  const viewer = () => ({ memberId: me().session.memberId, ownerId: me().household.ownerMemberId })
  const self = () => me().members.find((m) => m.id === me().session.memberId)
  return (
    <main class="px-4 pt-4">
      <Title text="設定" />
      <header class="wood-counter relative -mx-4 -mt-4 mb-4 h-47 border-b-[3px] border-ink" data-room-reveal>
        <h1 class="absolute top-5 left-4 font-display text-[26px] text-surface [paint-order:stroke_fill] [-webkit-text-stroke:2px_var(--color-ink)]">
          設定
        </h1>
        <span
          aria-hidden="true"
          class="absolute top-41.75 right-5.75 h-2.25 w-25.5 rounded-[50%] bg-[radial-gradient(circle,rgb(42_29_21/0.45)_1px,transparent_1.4px)] bg-size-[4px_4px]"
        />
        <img
          src="/room/phone.webp"
          alt=""
          draggable={false}
          class="absolute top-5.5 right-4 h-37.5 w-29"
          data-room-surface
        />
      </header>
      <Boundary>
        <p class="mb-4 text-sm text-stone-500">{me().household.name}</p>
        <Show when={self()}>{(member) => <YouSection member={member()} owner={isOwner(viewer())} />}</Show>
        <MembersSection
          members={me().members}
          ownerId={me().household.ownerMemberId}
          canManage={isOwner(viewer())}
        />
        <DayStartSection dayStart={me().household.dayStart} />
        <TagsSection />
        <InviteSection />
        <LogoutSection sessionId={me().session.id} />
        <SessionsSection canRevoke={isOwner(viewer())} />
      </Boundary>
    </main>
  )
}

function YouSection(props: { member: Member; owner: boolean }) {
  const { message, busy, run } = useRunner()
  const [editing, setEditing] = createSignal(false)
  const [name, setName] = createSignal(() => props.member.name)

  const save = async (event: SubmitEvent) => {
    event.preventDefault()
    const ok = await run(
      () =>
        send(() => client.api.members[':id'].$patch({ param: { id: props.member.id }, json: { name: name() } })),
      '名前を直しました',
    )
    if (ok) setEditing(false)
  }

  return (
    <section class="mb-8 flex flex-col gap-2" aria-label="あなた">
      <Show
        when={editing()}
        fallback={
          <button
            type="button"
            class="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-3 text-left active:bg-stone-50"
            onClick={() => {
              setName(props.member.name)
              setEditing(true)
            }}
            data-you
          >
            <span class="min-w-0 truncate">
              <span class="text-sm text-stone-500">あなた: </span>
              <span class="font-semibold">{props.member.name}</span>
              <Show when={props.owner}>
                <span class="ml-2 rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">持ち主</span>
              </Show>
            </span>
            <span class="shrink-0 text-sm font-semibold text-brand-600">名前を直す</span>
          </button>
        }
      >
        <form class="flex gap-2" onSubmit={save}>
          <input
            required
            maxlength={20}
            aria-label="あなたの名前"
            class={inputClass}
            value={name()}
            onInput={(e) => setName(e.currentTarget.value)}
          />
          <button
            type="submit"
            disabled={busy() || !name().trim()}
            class="min-h-11 shrink-0 rounded-xl bg-brand-600 px-4 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
          >
            保存
          </button>
          <button
            type="button"
            class="min-h-11 shrink-0 rounded-xl px-3 text-sm text-stone-500 active:bg-stone-100"
            onClick={() => setEditing(false)}
          >
            やめる
          </button>
        </form>
      </Show>
      <StatusLine message={message()} />
    </section>
  )
}

function MembersSection(props: { members: Member[]; ownerId: string | null; canManage: boolean }) {
  const active = createMemo(() => props.members.filter((m) => !m.archived))
  const archived = createMemo(() => props.members.filter((m) => m.archived))
  const { message, busy, run } = useRunner()
  const full = () => active().length >= MAX_MEMBERS

  return (
    <section class="mb-8 flex flex-col gap-3">
      <div class="flex items-baseline justify-between">
        <h2 class="text-sm font-semibold text-stone-600">メンバー</h2>
        <span class="text-xs text-stone-400">
          {active().length}/{MAX_MEMBERS}人
        </span>
      </div>
      <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white" data-members>
        <For keyed={(item) => item.id} each={active()}>
          {(member) => (
            <li class="flex min-h-12 items-center justify-between gap-2 px-3 py-1">
              <span class="min-w-0 truncate">
                {member().name}
                <Show when={member().id === props.ownerId}>
                  <span class="ml-2 rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">持ち主</span>
                </Show>
              </span>
              <Show when={props.canManage && member().id !== props.ownerId && active().length > 1}>
                <ConfirmButton
                  label="外す"
                  confirmLabel="外す"
                  class="shrink-0"
                  onConfirm={() =>
                    run(
                      () =>
                        send(() => client.api.members[':id'].archive.$post({ param: { id: member().id } })),
                      `${member().name}を外しました`,
                    )
                  }
                />
              </Show>
            </li>
          )}
        </For>
      </ul>
      <p class="text-xs text-stone-500">
        メンバーは招待で入るときに足します。
        <Show when={props.canManage}>
          外したメンバーの端末はログアウトします。反応・コメント・「作った人」は過去の記録に名前で残り、記録のシートの作った人の行からは消えます。
        </Show>
      </p>

      <StatusLine message={message()} />

      <Show when={archived().length > 0}>
        <h3 class="mt-2 text-xs font-semibold text-stone-500">外したメンバー</h3>
        <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
          <For keyed={(item) => item.id} each={archived()}>
            {(member) => (
              <li class="flex min-h-12 items-center justify-between gap-2 px-3 py-1">
                <span class="min-w-0 truncate text-sm text-stone-500">{member().name}</span>
                <Show when={props.canManage}>
                  <button
                    type="button"
                    disabled={busy() || full()}
                    class="min-h-11 shrink-0 rounded-lg px-3 text-sm text-brand-600 active:bg-brand-50 disabled:text-stone-300"
                    onClick={() =>
                      run(
                        () =>
                          send(() => client.api.members[':id'].restore.$post({ param: { id: member().id } })),
                        `${member().name}を戻しました`,
                      )
                    }
                  >
                    戻す
                  </button>
                </Show>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </section>
  )
}

function DayStartSection(props: { dayStart: number }) {
  const { message, busy, run } = useRunner()
  const save = async (select: HTMLSelectElement) => {
    const dayStart = Number(select.value)
    const ok = await run(async () => {
      await send(() => client.api.household.$patch({ json: { dayStart } }))
      rememberDayStart(dayStart)
    }, `1日の始まりを${dayStart}時にしました`)
    if (!ok) select.value = String(props.dayStart)
  }
  return (
    <section class="mb-8 flex flex-col gap-2">
      <label class="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-3">
        <span class="text-sm font-semibold text-stone-600">1日の始まり</span>
        <select
          class="min-h-11 bg-transparent text-right text-base font-semibold outline-none"
          disabled={busy()}
          value={String(props.dayStart)}
          onChange={(e) => void save(e.currentTarget)}
          data-day-start
        >
          <For each={DAY_START_HOURS}>{(hour) => <option value={String(hour)}>{hour}時</option>}</For>
        </select>
      </label>
      <p class="text-xs text-stone-500">
        この時刻までは、まだ前の日として扱います。家のみんなで同じ設定です。変えても、これまでの記録の日付は動きません
      </p>
      <StatusLine message={message()} />
    </section>
  )
}

function TagsSection() {
  const tags = createMemo(() => getTags())
  const remove = (id: string) => send(() => client.api.tags[':id'].$delete({ param: { id } }))
  return (
    <section class="mb-8 flex flex-col gap-3" aria-label="タグ">
      <h2 class="text-sm font-semibold text-stone-600">タグ</h2>
      <For each={TAG_KINDS}>
        {(kind) => (
          <div class="flex flex-col gap-1" data-tag-kind-section={kind}>
            <h3 class="text-xs font-semibold text-stone-500">{TAG_KIND_LABELS[kind]}</h3>
            <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
              <For keyed={(t) => t.id} each={tags().tags.filter((t) => t.kind === kind)}>
                {(tag) => (
                  <li class="flex min-h-12 items-center justify-between gap-2 px-3 py-1" data-tag-row={tag().name}>
                    <span class="flex min-w-0 items-center gap-2">
                      <TagChip tag={tag()} />
                      <span class="text-xs text-stone-400">{tag().uses}件</span>
                    </span>
                    <Show when={canDeleteTag(tag())}>
                      <ConfirmButton label="消す" confirmLabel="消す" class="shrink-0" onConfirm={() => remove(tag().id)} />
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          </div>
        )}
      </For>
      <p class="text-xs text-stone-500">
        消せるのは自分で足したタグだけで、消すと付けた記録・料理からも外れます。足したタグは名前を直せません。評価は決まった5つで、足すことはできません
      </p>
    </section>
  )
}

type Invite = { url: string; code: string; expiresAt: number }

function InviteSection() {
  const { message, busy, run } = useRunner()
  const [invite, setInvite] = createSignal<Invite | null>(null)

  const createInvite = () =>
    run(async () => setInvite(await send(() => client.api.invites.$post(), { revalidate: false })), '')

  return (
    <section class="mb-8 flex flex-col gap-3">
      <h2 class="text-sm font-semibold text-stone-600">招待(メンバー・別の端末を足す)</h2>
      <Show
        when={invite()}
        fallback={
          <button
            type="button"
            disabled={busy()}
            class="min-h-12 rounded-xl border border-brand-500 bg-white font-semibold text-brand-700 active:bg-brand-50 disabled:opacity-60"
            onClick={() => void createInvite()}
          >
            招待リンクとコードを作る
          </button>
        }
      >
        {(current) => (
          <div class="flex flex-col items-center gap-4 rounded-xl border border-stone-200 bg-white p-4" data-invite>
            <p class="text-center text-sm text-stone-600">
              招待する端末のカメラで QR を読むか、リンクを送ってください。ホーム画面に追加したアプリでは、下のコードを入れます。
            </p>
            <QrCode text={current().url} label="招待リンクの QR コード" />
            <div class="flex w-full flex-col items-center gap-2">
              <p class="w-full break-all rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-600" data-invite-url>
                {current().url}
              </p>
              <CopyButton text={current().url} label="リンクをコピー" />
            </div>
            <InviteCode code={current().code} />
            <p class="text-center text-xs text-stone-500">
              {formatDay(japanDay(current().expiresAt))}
              {new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', hour: 'numeric', minute: '2-digit' }).format(current().expiresAt)}
              まで、1回だけ使えます。リンクかコードのどちらかを使うと、もう片方も使えなくなります。
            </p>
            <button
              type="button"
              class="min-h-11 rounded-lg px-3 text-sm text-stone-500 active:bg-stone-100"
              onClick={() => setInvite(null)}
            >
              閉じる
            </button>
          </div>
        )}
      </Show>
      <StatusLine message={message()?.text ? message() : null} />
    </section>
  )
}

function LogoutSection(props: { sessionId: string }) {
  const logout = async () => {
    await send(() => client.api.sessions[':id'].$delete({ param: { id: props.sessionId } }), {
      revalidate: false,
    })
    await clearOfflineCaches()
    setSignedOut(true)
  }
  return (
    <section class="mb-8">
      <ConfirmButton
        label="この端末からログアウト"
        confirmLabel="ログアウトする"
        class="w-full border border-stone-300 bg-white text-stone-700"
        onConfirm={logout}
      />
    </section>
  )
}

function SessionsSection(props: { canRevoke: boolean }) {
  const [open, setOpen] = createSignal(false)
  return (
    <details class="mb-10 rounded-xl border border-stone-200 bg-white" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary class="flex min-h-12 cursor-pointer items-center px-3 text-sm font-semibold text-stone-600">
        ログイン中の端末
      </summary>
      <Show when={open()}>
        <Boundary>
          <SessionList canRevoke={props.canRevoke} />
        </Boundary>
      </Show>
    </details>
  )
}

function SessionList(props: { canRevoke: boolean }) {
  const sessions = createMemo(() => getSessions())
  const today = houseToday()
  const revoke = (id: string) => send(() => client.api.sessions[':id'].$delete({ param: { id } }))
  return (
    <ul class="divide-y divide-stone-200 border-t border-stone-200" data-sessions>
      <For keyed={(item) => item.id} each={sessions()}>
        {(session) => (
          <li class="flex items-center justify-between gap-2 px-3 py-2">
            <div class="min-w-0">
              <p class="truncate text-sm font-medium">
                {session().memberName}の端末
                <Show when={session().current}>
                  <span class="ml-2 rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">この端末</span>
                </Show>
              </p>
              <p class="text-xs text-stone-500">
                <Show when={session().name}>{(name) => <>{name()}・</>}</Show>
                最後に使った日 {formatDay(japanDay(session().lastUsedAt))}({agoLabel(japanDay(session().lastUsedAt), today)})
              </p>
            </div>
            <Show when={props.canRevoke && !session().current}>
              <ConfirmButton
                label="ログアウトさせる"
                confirmLabel="ログアウトさせる"
                class="shrink-0"
                onConfirm={() => revoke(session().id)}
              />
            </Show>
          </li>
        )}
      </For>
    </ul>
  )
}
