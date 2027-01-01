import type { JSX } from '@solidjs/web'
import { Errored, Loading, createEffect } from 'solid-js'
import { ApiError } from '../api'

function message(error: unknown) {
  if (error instanceof ApiError && error.status === 0) {
    return 'オフラインで、前に開いたことのない画面です。つながってから開き直してください'
  }
  return error instanceof Error ? error.message : '読み込めませんでした'
}

export function Boundary(props: { children: JSX.Element }) {
  return (
    <Errored
      fallback={(error, reset) => (
        <div class="flex flex-col items-center gap-3 p-6 text-center">
          <p class="text-sm text-stone-500">{message(error())}</p>
          <button
            type="button"
            class="min-h-11 rounded-lg px-4 text-sm font-semibold text-brand-600 active:bg-brand-50"
            onClick={() => reset()}
          >
            もう一度読む
          </button>
        </div>
      )}
    >
      <Loading fallback={<p class="p-6 text-center text-sm text-stone-400">読み込んでいます…</p>}>
        {props.children}
      </Loading>
    </Errored>
  )
}

export function Title(props: { text: string }) {
  createEffect(
    () => props.text,
    (text) => {
      document.title = `${text} | uMaクッキング`
    },
  )
  return null
}
