import { For, Show, createMemo, createSignal } from 'solid-js'
import { agoLabel, formatDay, todayInJapan } from '~/lib/dates'
import { MAX_MEMBERS, moveItem } from '~/lib/members'
import type { Member } from '~/worker/queries'
import {
  client,
  clearOfflineCaches,
  errorMessage,
  getMe,
  getSessions,
  send,
  setSignedOut,
} from '../api'
import { Boundary, Title } from '../components/Boundary'
import { ConfirmButton } from '../components/ConfirmButton'
import { CopyButton, InviteCode, QrCode } from '../components/Invite'

const inputClass =
  'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

const japanDay = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(ms)

type Message = { ok: boolean; text: string } | null

// 操作はどれもその場でサーバーに送り、通ったら読み直す。結果はその節の下に1行で出す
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
  return (
    <main class="px-4 pt-4">
      <Title text="設定" />
      <h1 class="mb-1 text-xl font-bold">設定</h1>
      <Boundary>
        <p class="mb-6 text-sm text-stone-500">{me().household.name}</p>
        <MembersSection members={me().members} />
        <DevicesSection />
      </Boundary>
    </main>
  )
}

function MembersSection(props: { members: Member[] }) {
  const active = createMemo(() => props.members.filter((m) => !m.archived))
  const archived = createMemo(() => props.members.filter((m) => m.archived))
  const { message, busy, run } = useRunner()
  const [newName, setNewName] = createSignal('')
  const full = () => active().length >= MAX_MEMBERS

  const rename = (member: Member, value: string) => {
    if (value.trim() === member.name) return
    void run(
      () => send(() => client.api.members[':id'].$patch({ param: { id: member.id }, json: { name: value } })),
      '名前を変えました',
    )
  }

  const move = (index: number, delta: -1 | 1) => {
    const ids = moveItem(
      active().map((m) => m.id),
      index,
      delta,
    )
    void run(() => send(() => client.api.members.order.$put({ json: { ids } })), '並び順を変えました')
  }

  const add = async (event: SubmitEvent) => {
    event.preventDefault()
    const ok = await run(
      () => send(() => client.api.members.$post({ json: { name: newName() } })),
      'メンバーを足しました',
    )
    if (ok) setNewName('')
  }

  return (
    <section class="mb-10 flex flex-col gap-3">
      <div class="flex items-baseline justify-between">
        <h2 class="text-sm font-semibold text-stone-600">メンバー</h2>
        <span class="text-xs text-stone-400">
          {active().length}/{MAX_MEMBERS}人
        </span>
      </div>
      <ul class="flex flex-col gap-2">
        <For keyed={(item) => item.id} each={active()}>
          {(member, i) => (
            <li class="flex items-center gap-1">
              <input
                required
                maxlength={20}
                aria-label={`${i() + 1}人目の名前`}
                class={inputClass}
                value={member().name}
                onChange={(e) => rename(member(), e.currentTarget.value)}
              />
              <button
                type="button"
                aria-label="上へ"
                disabled={busy() || i() === 0}
                class="size-11 shrink-0 rounded-lg text-stone-500 active:bg-stone-100 disabled:text-stone-200"
                onClick={() => move(i(), -1)}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label="下へ"
                disabled={busy() || i() === active().length - 1}
                class="size-11 shrink-0 rounded-lg text-stone-500 active:bg-stone-100 disabled:text-stone-200"
                onClick={() => move(i(), 1)}
              >
                ↓
              </button>
              <Show when={active().length > 1}>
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
        外したメンバーの★と「作った人」は過去の記録と平均に残ります。記録画面の★と作った人の行、一覧のメンバー別平均からは消えます。
      </p>

      <Show
        when={!full()}
        fallback={
          <p class="rounded-xl bg-stone-100 px-3 py-2.5 text-sm text-stone-600" data-members-full>
            メンバーは{MAX_MEMBERS}人までです。足すときは、先にだれかを外してください
          </p>
        }
      >
        <form class="flex gap-2" onSubmit={add}>
          <input
            maxlength={20}
            placeholder="新しいメンバーの名前"
            aria-label="新しいメンバーの名前"
            class={inputClass}
            value={newName()}
            onInput={(e) => setNewName(e.currentTarget.value)}
          />
          <button
            type="submit"
            disabled={busy() || !newName().trim()}
            class="min-h-11 shrink-0 rounded-xl bg-brand-600 px-4 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
          >
            足す
          </button>
        </form>
      </Show>

      <StatusLine message={message()} />

      <Show when={archived().length > 0}>
        <h3 class="mt-2 text-xs font-semibold text-stone-500">外したメンバー</h3>
        <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
          <For keyed={(item) => item.id} each={archived()}>
            {(member) => (
              <li class="flex items-center justify-between gap-2 px-3 py-1">
                <span class="min-w-0 truncate text-sm text-stone-500">{member().name}</span>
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
              </li>
            )}
          </For>
        </ul>
      </Show>
    </section>
  )
}

type Invite = { url: string; code: string; expiresAt: number }

function DevicesSection() {
  const me = createMemo(() => getMe())
  const sessions = createMemo(() => getSessions())
  const activeMembers = createMemo(() => me().members.filter((m) => !m.archived))
  const { message, busy, run } = useRunner()
  const [invite, setInvite] = createSignal<Invite | null>(null)
  const today = todayInJapan()

  const createInvite = () =>
    run(async () => setInvite(await send(() => client.api.invites.$post(), { revalidate: false })), '')

  const updateCurrent = (json: { name?: string; memberId?: string }, done: string) =>
    run(() => send(() => client.api.sessions.current.$patch({ json })), done)

  const revoke = (id: string) =>
    send(() => client.api.sessions[':id'].$delete({ param: { id } }))

  const logout = async () => {
    await send(() => client.api.sessions[':id'].$delete({ param: { id: me().session.id } }), {
      revalidate: false,
    })
    await clearOfflineCaches()
    setSignedOut(true)
  }

  return (
    <section class="mb-10 flex flex-col gap-3">
      <h2 class="text-sm font-semibold text-stone-600">この端末</h2>
      <div class="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-3">
        <label class="flex flex-col gap-1">
          <span class="text-xs text-stone-500">端末の名前</span>
          <input
            maxlength={30}
            placeholder="例: わたしの iPhone"
            class={inputClass}
            value={me().session.name ?? ''}
            onChange={(e) => updateCurrent({ name: e.currentTarget.value }, '端末の名前を変えました')}
          />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs text-stone-500">この端末を使う人(記録の「作った人」の初期値)</span>
          <select
            class={inputClass}
            value={me().session.memberId}
            onChange={(e) => updateCurrent({ memberId: e.currentTarget.value }, '使う人を変えました')}
          >
            <For keyed={(item) => item.id} each={activeMembers()}>{(m) => <option value={m().id}>{m().name}</option>}</For>
          </select>
        </label>
      </div>

      <h2 class="mt-4 text-sm font-semibold text-stone-600">別の端末を招待</h2>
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

      <h2 class="mt-4 text-sm font-semibold text-stone-600">ログイン中の端末</h2>
      <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white" data-sessions>
        <For keyed={(item) => item.id} each={sessions()}>
          {(session) => (
            <li class="flex items-center justify-between gap-2 px-3 py-2">
              <div class="min-w-0">
                <p class="truncate text-sm font-medium">
                  {session().name ?? '名前なし'}
                  <Show when={session().current}>
                    <span class="ml-2 rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">この端末</span>
                  </Show>
                </p>
                <p class="text-xs text-stone-500">
                  {session().memberName}・最後に使った日 {formatDay(japanDay(session().lastUsedAt))}(
                  {agoLabel(japanDay(session().lastUsedAt), today)})
                </p>
              </div>
              <Show when={!session().current}>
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

      <StatusLine message={message()?.text ? message() : null} />

      <ConfirmButton
        label="この端末からログアウト"
        confirmLabel="ログアウトする"
        class="mt-4 w-full border border-stone-300 bg-white text-stone-700"
        onConfirm={logout}
      />
    </section>
  )
}
