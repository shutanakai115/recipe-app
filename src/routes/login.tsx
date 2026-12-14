import { createFileRoute, redirect } from '@tanstack/solid-router'
import { Show } from 'solid-js'
import { getSession } from '~/fns/session'
import { handleLogin } from '~/server/login'

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { error?: 1 } =>
    search.error ? { error: 1 } : {},
  beforeLoad: async () => {
    if (await getSession()) throw redirect({ to: '/dishes' })
  },
  server: {
    handlers: {
      POST: ({ request }) => handleLogin(request),
    },
  },
  head: () => ({ meta: [{ title: 'ログイン | じすいログ' }] }),
  component: LoginPage,
})

function LoginPage() {
  const search = Route.useSearch()
  return (
    <main class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <h1 class="mb-1 text-2xl font-bold">じすいログ</h1>
      <p class="mb-8 text-sm text-stone-500">家の合言葉を入れてください</p>
      <form method="post" action="/login" class="flex flex-col gap-3">
        <input
          name="passphrase"
          type="password"
          autocomplete="current-password"
          required
          placeholder="合言葉"
          class="rounded-xl border border-stone-300 bg-white px-4 py-3 text-base outline-none focus:border-brand-500"
        />
        <Show when={search().error}>
          <p class="text-sm text-red-600">合言葉が違います</p>
        </Show>
        <button
          type="submit"
          class="rounded-xl bg-brand-600 py-3 font-semibold text-white active:bg-brand-700"
        >
          入る
        </button>
      </form>
    </main>
  )
}
