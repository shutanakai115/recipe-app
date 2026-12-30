import { useLocation } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { Show, createEffect, onSettled } from 'solid-js'
import { MoveBanner } from './components/MoveBanner'
import { TabBar } from './components/TabBar'
import { TvPanel, TvSnow } from './components/Tv'
import { doneNote, notice, signedOut } from './api'
import { SignedOutPage } from './pages/SignedOut'
import { rememberAppEntry } from './back'
import { forwardToNewHost, onOldHost } from './move'
import { applyUpdate, needRefresh, online } from './pwa'
import { ChefButton } from './room/ChefButton'
import { RoomStage } from './room/Room'
import { preloadRoom } from './room/motion'
import { PageFrame } from './room/page-frame'

export function Shell(props: { children: JSX.Element }) {
  const location = useLocation()
  rememberAppEntry()
  onSettled(() => {
    const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 500))
    idle(preloadRoom)
  })
  createEffect(signedOut, (out) => {
    if (out) forwardToNewHost(true)
  })
  return (
    <>
      <Show when={location.pathname !== '/join'} fallback={props.children}>
        <Show when={!signedOut()} fallback={onOldHost ? null : <SignedOutPage />}>
          <div class="mx-auto min-h-dvh max-w-xl pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
            <Show when={!online()}>
              <p
                role="status"
                class="sticky top-0 z-20 bg-stone-800 px-4 py-2 text-center text-xs text-white"
              >
                {location.pathname === '/shopping'
                  ? 'オフラインです。買った物の印はこの端末に残し、つながったら送ります'
                  : 'オフラインです。前に開いたときの内容を出しています。記録や変更は送れません'}
              </p>
            </Show>
            <Show when={onOldHost}>
              <MoveBanner />
            </Show>
            <PageFrame>{props.children}</PageFrame>
            <TabBar />
            <TvPanel />
            <TvSnow />
            <ChefButton />
            <RoomStage />
          </div>
        </Show>
      </Show>
      <Show when={notice()}>
        {(message) => (
          <p
            role="alert"
            class="fixed inset-x-4 bottom-[calc(8rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md rounded-xl bg-red-700 px-4 py-3 text-sm text-white shadow-lg"
          >
            {message()}
          </p>
        )}
      </Show>
      <Show when={doneNote()}>
        {(message) => (
          <p
            role="status"
            class="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md rounded-xl border-2 border-ink bg-ink px-4 py-3 text-sm font-bold text-surface shadow-hard-sm"
            data-done-note
          >
            {message()}
          </p>
        )}
      </Show>
      <Show when={needRefresh()}>
        <div
          role="status"
          class="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-xl items-center justify-between gap-3 px-4"
        >
          <div class="flex w-full items-center justify-between gap-3 rounded-xl bg-stone-900 py-1 pl-4 pr-1 text-sm text-white shadow-lg">
            <span>新しい版があります</span>
            <button
              type="button"
              class="min-h-11 rounded-lg bg-brand-500 px-4 font-semibold active:bg-brand-600"
              onClick={() => void applyUpdate()}
            >
              更新
            </button>
          </div>
        </div>
      </Show>
    </>
  )
}
