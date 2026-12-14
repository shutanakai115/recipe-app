import { createFileRoute, useRouter } from '@tanstack/solid-router'
import { For, Show, createSignal } from 'solid-js'
import { getMembers, renameMembers } from '~/fns/members'

export const Route = createFileRoute('/_app/settings')({
  loader: () => getMembers(),
  head: () => ({ meta: [{ title: '設定 | じすいログ' }] }),
  component: SettingsPage,
})

function SettingsPage() {
  const members = Route.useLoaderData()
  const context = Route.useRouteContext()
  const router = useRouter()
  const [names, setNames] = createSignal(() =>
    Object.fromEntries(members().map((m) => [m.id, m.name])),
  )
  const [message, setMessage] = createSignal<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = createSignal(false)

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    setSaving(true)
    setMessage(null)
    try {
      const result = await renameMembers({
        data: members().map((m) => ({ id: m.id, name: names()[m.id] ?? m.name })),
      })
      setMessage(result.ok ? { ok: true, text: '保存しました' } : { ok: false, text: result.error })
      if (result.ok) await router.invalidate()
    } catch {
      setMessage({ ok: false, text: '保存できませんでした' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <main class="px-4 pt-4">
      <h1 class="mb-1 text-xl font-bold">設定</h1>
      <p class="mb-6 text-sm text-stone-500">{context().household.name}</p>

      <form class="mb-10 flex flex-col gap-3" onSubmit={submit}>
        <h2 class="text-sm font-semibold text-stone-600">メンバーの名前</h2>
        <For each={members()}>
          {(member, i) => (
            <label class="flex items-center gap-3">
              <span class="w-16 shrink-0 text-sm text-stone-500">{i() + 1}人目</span>
              <input
                required
                maxlength={20}
                class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500"
                value={names()[member.id] ?? ''}
                onInput={(e) => {
                  const value = e.currentTarget.value
                  setNames((prev) => ({ ...prev, [member.id]: value }))
                }}
              />
            </label>
          )}
        </For>
        <Show when={message()}>
          {(m) => (
            <p class={['text-sm', m().ok ? 'text-emerald-700' : 'text-red-600']}>{m().text}</p>
          )}
        </Show>
        <button
          type="submit"
          disabled={saving()}
          class="rounded-xl bg-brand-600 py-3 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
        >
          保存する
        </button>
      </form>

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
