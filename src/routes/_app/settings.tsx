import { createFileRoute, useRouter } from '@tanstack/solid-router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { ConfirmButton } from '~/components/ConfirmButton'
import {
  addMember,
  archiveMember,
  getMembers,
  renameMember,
  reorderMembers,
  restoreMember,
} from '~/fns/members'
import type { Validation } from '~/lib/log-input'
import { MAX_MEMBERS, moveItem } from '~/lib/members'
import type { Member } from '~/server/queries'

export const Route = createFileRoute('/_app/settings')({
  loader: () => getMembers(),
  head: () => ({ meta: [{ title: '設定 | じすいログ' }] }),
  component: SettingsPage,
})

const inputClass =
  'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

function SettingsPage() {
  const members = Route.useLoaderData()
  const context = Route.useRouteContext()
  const router = useRouter()
  const active = createMemo(() => members().filter((m) => !m.archived))
  const archived = createMemo(() => members().filter((m) => m.archived))
  const [message, setMessage] = createSignal<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = createSignal(false)
  const [newName, setNewName] = createSignal('')

  // 操作はどれもその場でサーバーに送り、通ったら読み直す
  const run = async (action: () => Promise<Validation<null>>, done: string) => {
    setBusy(true)
    setMessage(null)
    try {
      const result = await action()
      setMessage(result.ok ? { ok: true, text: done } : { ok: false, text: result.error })
      if (result.ok) await router.invalidate()
      return result.ok
    } catch {
      setMessage({ ok: false, text: '保存できませんでした。通信を確かめてもう一度試してください' })
      return false
    } finally {
      setBusy(false)
    }
  }

  const rename = (member: Member, value: string) => {
    if (value.trim() === member.name) return
    void run(() => renameMember({ data: { id: member.id, name: value } }), '名前を変えました')
  }

  const move = (index: number, delta: -1 | 1) => {
    const ids = moveItem(
      active().map((m) => m.id),
      index,
      delta,
    )
    void run(() => reorderMembers({ data: { ids } }), '並び順を変えました')
  }

  const add = async (event: SubmitEvent) => {
    event.preventDefault()
    const ok = await run(() => addMember({ data: { name: newName() } }), 'メンバーを足しました')
    if (ok) setNewName('')
  }

  const full = () => active().length >= MAX_MEMBERS

  return (
    <main class="px-4 pt-4">
      <h1 class="mb-1 text-xl font-bold">設定</h1>
      <p class="mb-6 text-sm text-stone-500">{context().household.name}</p>

      <section class="mb-10 flex flex-col gap-3">
        <div class="flex items-baseline justify-between">
          <h2 class="text-sm font-semibold text-stone-600">メンバー</h2>
          <span class="text-xs text-stone-400">
            {active().length}/{MAX_MEMBERS}人
          </span>
        </div>
        <ul class="flex flex-col gap-2">
          <For each={active()}>
            {(member, i) => (
              <li class="flex items-center gap-1">
                <input
                  required
                  maxlength={20}
                  aria-label={`${i() + 1}人目の名前`}
                  class={inputClass}
                  value={member.name}
                  onChange={(e) => rename(member, e.currentTarget.value)}
                />
                <button
                  type="button"
                  aria-label="上へ"
                  disabled={busy() || i() === 0}
                  class="shrink-0 rounded-lg px-2.5 py-2 text-stone-500 active:bg-stone-100 disabled:text-stone-200"
                  onClick={() => move(i(), -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="下へ"
                  disabled={busy() || i() === active().length - 1}
                  class="shrink-0 rounded-lg px-2.5 py-2 text-stone-500 active:bg-stone-100 disabled:text-stone-200"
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
                      run(() => archiveMember({ data: { id: member.id } }), `${member.name}を外しました`)
                    }
                  />
                </Show>
              </li>
            )}
          </For>
        </ul>
        <p class="text-xs text-stone-500">
          外したメンバーの★は過去の記録と平均に残ります。記録画面の★の行と、一覧のメンバー別平均からは消えます。
        </p>

        <form class="flex gap-2" onSubmit={add}>
          <input
            maxlength={20}
            placeholder={full() ? `${MAX_MEMBERS}人までです` : '新しいメンバーの名前'}
            disabled={full()}
            class={inputClass}
            value={newName()}
            onInput={(e) => setNewName(e.currentTarget.value)}
          />
          <button
            type="submit"
            disabled={busy() || full() || !newName().trim()}
            class="shrink-0 rounded-xl bg-brand-600 px-4 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
          >
            足す
          </button>
        </form>

        <Show when={message()}>
          {(m) => (
            <p role="status" class={['text-sm', m().ok ? 'text-emerald-700' : 'text-red-600']}>
              {m().text}
            </p>
          )}
        </Show>

        <Show when={archived().length > 0}>
          <h3 class="mt-2 text-xs font-semibold text-stone-500">外したメンバー</h3>
          <ul class="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
            <For each={archived()}>
              {(member) => (
                <li class="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span class="min-w-0 truncate text-sm text-stone-500">{member.name}</span>
                  <button
                    type="button"
                    disabled={busy() || full()}
                    class="shrink-0 rounded-lg px-3 py-2 text-sm text-brand-600 active:bg-brand-50 disabled:text-stone-300"
                    onClick={() =>
                      run(() => restoreMember({ data: { id: member.id } }), `${member.name}を戻しました`)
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

      <form method="post" action="/logout">
        <button
          type="submit"
          class="w-full rounded-xl border border-stone-300 bg-white py-3 text-stone-700 active:bg-stone-100"
        >
          ログアウト
        </button>
      </form>
    </main>
  )
}
