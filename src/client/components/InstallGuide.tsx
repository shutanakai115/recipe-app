import type { JSX } from '@solidjs/web'
import { Match, Switch } from 'solid-js'
import type { InstallGuide as GuideKind } from '~/lib/install'
import { installPrompt, installed, setInstallPrompt } from '../pwa'
import { CopyButton, InviteCode } from './Invite'

function ShareIcon() {
  return (
    <svg
      class="mx-1 inline size-5 -translate-y-0.5 text-sky-600"
      viewBox="0 0 24 24"
      aria-label="共有"
      role="img"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M12 3v12M8 7l4-4 4 4M7 10H5v11h14V10h-2" />
    </svg>
  )
}

function Step(props: { n: number; children: JSX.Element }) {
  return (
    <li class="flex gap-3">
      <span class="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
        {props.n}
      </span>
      <span class="pt-0.5">{props.children}</span>
    </li>
  )
}

// 招待をブラウザで開いたときの手引き。招待はまだ使わず、ホーム画面に追加したアプリの中でコードを入れてもらう。
// iPhone はホーム画面のアプリと Safari で Cookie が別なので、ここでログインしてもアプリの中では未ログインになる
export function InstallGuide(props: { kind: GuideKind; code: string; onUseInBrowser: () => void }) {
  const promptInstall = async () => {
    const event = installPrompt()
    if (!event) return
    await event.prompt()
    await event.userChoice.catch(() => null)
    setInstallPrompt(null)
  }

  return (
    <div class="flex flex-col gap-6" data-install-guide={props.kind}>
      <div>
        <h1 class="text-xl font-bold">ホーム画面に追加して使います</h1>
        <p class="mt-1 text-sm text-stone-500">
          ホーム画面のアプリから開くと、ブラウザの画面より広く使えて、電波が無いときも前に見た内容が出ます。
        </p>
      </div>

      <section class="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4">
        <h2 class="text-sm font-semibold text-stone-600">1. ホーム画面に追加する</h2>
        <Switch>
          <Match when={props.kind === 'ios-safari'}>
            <ol class="flex flex-col gap-3 text-sm">
              <Step n={1}>
                <>
                  画面の下(iPad は上)の共有ボタン
                  <ShareIcon />
                  を押す
                </>
              </Step>
              <Step n={2}>「ホーム画面に追加」を押す(無ければ、下にずらすと出ます)</Step>
              <Step n={3}>右上の「追加」を押す</Step>
            </ol>
          </Match>
          <Match when={props.kind === 'ios-other'}>
            <p class="text-sm">
              iPhone でホーム画面に追加できるのは Safari だけです。このページのリンクをコピーして、Safari で開き直してください。
            </p>
            <CopyButton text={location.href} label="このページのリンクをコピー" class="self-start" />
          </Match>
          <Match when={installed()}>
            <p class="text-sm">追加しました。ホーム画面の「じすいログ」を開いてください。</p>
          </Match>
          <Match when={installPrompt()}>
            <button
              type="button"
              class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700"
              onClick={() => void promptInstall()}
            >
              ホーム画面に追加する
            </button>
          </Match>
          <Match when={props.kind === 'android'}>
            <ol class="flex flex-col gap-3 text-sm">
              <Step n={1}>ブラウザの右上のメニュー(縦に3つ並んだ点)を開く</Step>
              <Step n={2}>「ホーム画面に追加」か「アプリをインストール」を押す</Step>
            </ol>
          </Match>
          <Match when={props.kind === 'other'}>
            <p class="text-sm">
              このブラウザではホーム画面に追加できません。スマホで開くか、下の「このままブラウザで使う」を押してください。
            </p>
          </Match>
        </Switch>
      </section>

      <section class="flex flex-col items-center gap-3 rounded-xl border border-stone-200 bg-white p-4">
        <h2 class="self-start text-sm font-semibold text-stone-600">
          2. 追加したアプリを開いて、このコードを入れる
        </h2>
        <InviteCode code={props.code} />
        <p class="text-center text-xs text-stone-500">
          コードは24時間のうちに1回だけ使えます。使うまで、この画面は閉じても大丈夫です(リンクを開き直せばまた出ます)。
        </p>
      </section>

      <button
        type="button"
        class="mx-auto min-h-11 px-3 text-sm text-stone-500 underline underline-offset-4 active:text-stone-700"
        onClick={() => props.onUseInBrowser()}
      >
        このままブラウザで使う
      </button>
    </div>
  )
}
