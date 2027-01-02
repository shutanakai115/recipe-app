import { For, Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'
import {
  HOLD_MS,
  SWITCHED_ON,
  type Step,
  broadcastOf,
  channelOf,
  knobAngle,
  playedTo,
  readTouch,
  shownOn,
  stepScene,
  turnChannel,
} from '~/lib/hige-bangumi'
import { EyeEmblem } from '../components/EyeEmblem'
import { animate } from '../motion'
import { flashSnow, snow } from '../tv'
import { Lettering } from './Lettering'
import { Noise } from './Noise'
import { createProjector } from './projector'

const CUT_JUMP: Keyframe[] = [
  { transform: 'scale(1.03) translate(-1.2%, 0.4%) skewX(1deg)' },
  { transform: 'scale(1.03) translate(0.8%, -0.6%) skewX(-0.7deg)' },
  { transform: 'none' },
]

export function Television(props: { playing: boolean }) {
  const [viewing, setViewing] = createSignal(SWITCHED_ON)
  const [paused, setPaused] = createSignal(false)
  const [visible, setVisible] = createSignal(!document.hidden)
  const [inView, setInView] = createSignal(true)
  const [held, setHeld] = createSignal(false)
  let picture!: HTMLDivElement

  const episode = createMemo(() => broadcastOf(viewing())?.episode ?? null)
  const rolling = createMemo(() => props.playing && !paused() && visible() && inView())
  const projector = createProjector({
    episode,
    rolling,
    fast: held,
    onFrame: (at) => setViewing((now) => playedTo(now, at)),
  })

  const onAir = createMemo(() => {
    const broadcast = broadcastOf(viewing())
    const shown = shownOn(viewing())
    if (projector.reel() !== 'ready' || !broadcast || !shown || shown.scene.kind === 'static') return null
    return { broadcast, shown }
  })
  const covered = createMemo(() => onAir() === null)
  const sceneIndex = createMemo(() => onAir()?.shown.index)

  createEffect(sceneIndex, () => {
    animate(picture, CUT_JUMP, { duration: 140 })
  })

  onSettled(() => {
    const look = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', look)
    const gaze = new IntersectionObserver((entries) => setInView(entries.at(-1)!.isIntersecting))
    gaze.observe(picture)
    return () => {
      document.removeEventListener('visibilitychange', look)
      gaze.disconnect()
    }
  })

  const turn = (by: Step) => {
    projector.soundOn()
    flashSnow(() => {
      setPaused(false)
      setViewing((now) => turnChannel(now, by))
    })
  }

  const step = (by: Step) => {
    if (projector.reel() !== 'ready') return
    const next = stepScene(viewing(), by)
    setViewing(next)
    projector.seek(next.at)
  }

  let press: { from: number; at: number } | null = null
  let holding: ReturnType<typeof setTimeout> | undefined
  const letGo = () => {
    const ended = press
    press = null
    clearTimeout(holding)
    setHeld(false)
    return ended
  }

  const release = (e: PointerEvent & { currentTarget: HTMLElement }) => {
    const ended = letGo()
    if (!ended) return
    const touch = readTouch(
      { from: ended.from, to: e.clientX, heldMs: e.timeStamp - ended.at },
      e.currentTarget.getBoundingClientRect(),
    )
    if (touch.kind === 'channel') turn(touch.by)
    else if (touch.kind === 'scene' && !projector.hushed()) step(touch.by)
  }

  return (
    <div class="flex h-full flex-col bg-canvas font-black">
      <div class="tube relative min-h-0 flex-1 overflow-hidden bg-tube select-none">
        <div ref={(el) => (picture = el)} class="absolute inset-0">
          <video
            ref={projector.screen}
            playsinline
            loop
            preload="auto"
            aria-hidden="true"
            class="pointer-events-none size-full object-cover"
            onLoadedData={projector.onLoadedData}
            onTimeUpdate={projector.onTimeUpdate}
            onError={projector.onError}
          />
          <Show when={onAir()}>
            {(now) => (
              <>
                <div aria-hidden="true" class="film-scratch" />
                <div aria-hidden="true" class="film-dust" />
                <Lettering broadcast={now().broadcast} shown={now().shown} />
              </>
            )}
          </Show>
        </div>
        <div
          aria-hidden="true"
          class={[
            'absolute inset-0',
            { 'transition-opacity duration-90 ease-linear motion-reduce:transition-none': !covered() },
          ]}
          style={{ opacity: String(covered() ? 1 : snow()) }}
          data-snow={episode() === null ? '' : undefined}
        >
          <Noise live={covered() || snow() > 0} />
        </div>
        <div aria-hidden="true" class="tube-band" />
        <div aria-hidden="true" class="tube-flicker" />
        <div aria-hidden="true" class="tube-glass" />
        <TubeEdge />
        <div
          class="absolute inset-0 touch-none [-webkit-touch-callout:none]"
          onPointerDown={(e) => {
            if (!e.isPrimary) return
            press = { from: e.clientX, at: e.timeStamp }
            e.currentTarget.setPointerCapture(e.pointerId)
            holding = setTimeout(() => setHeld(true), HOLD_MS)
          }}
          onPointerUp={release}
          onPointerCancel={letGo}
          onClick={projector.soundOn}
          onContextMenu={(e) => e.preventDefault()}
        />
        <Show when={held() && rolling() && projector.reel() === 'ready'}>
          <p class="fast-mark">2倍速</p>
        </Show>
        <Show when={projector.hushed() && episode() !== null && projector.reel() !== 'failed'}>
          <button type="button" class="sound-button" onClick={projector.soundOn}>
            <MutedIcon />
            音を出す
          </button>
        </Show>
        <Show when={projector.reel() === 'failed'}>
          <div role="status" class="absolute inset-0 m-auto flex h-fit w-fit flex-col items-center gap-3 rounded-xl border-[3px] border-ink bg-surface px-5 py-4">
            <p>うまく映りませんでした</p>
            <button
              type="button"
              class="min-h-11 rounded-full border-[2.5px] border-ink bg-highlight px-5 shadow-hard-sm"
              onClick={projector.retry}
            >
              もう一度
            </button>
          </div>
        </Show>
      </div>
      <div class="shrink-0 border-t-[3px] border-ink bg-done pb-[env(safe-area-inset-bottom)]">
        <div class="flex h-18 items-center gap-3 px-4">
          <p class="min-w-12.5 rounded-lg bg-ink px-2 py-0.75 text-center font-display text-2xl leading-[1.1] font-normal text-highlight">
            <span class="sr-only">チャンネル</span>
            {channelOf(viewing())}
          </p>
          <div class="flex flex-col items-center gap-0.75 text-[9px]">
            <button
              type="button"
              aria-label="チャンネルを変える"
              class="relative size-12.5 rounded-full border-[2.5px] border-ink bg-wall shadow-[0_3px_0_var(--color-ink)]"
              onClick={() => turn(1)}
            >
              <span
                aria-hidden="true"
                class="absolute inset-0 transition-transform duration-250 ease-out motion-reduce:transition-none"
                style={{ transform: `rotate(${knobAngle(viewing())}deg)` }}
              >
                <span class="absolute top-1 left-1/2 -ml-0.5 h-3.75 w-1 rounded-sm bg-ink" />
              </span>
            </button>
            <span aria-hidden="true">チャンネル</span>
          </div>
          <button
            type="button"
            aria-label={paused() ? '再生する' : '止める'}
            disabled={episode() === null}
            class="grid size-11 place-items-center rounded-full border-[2.5px] border-ink bg-wall shadow-[0_3px_0_var(--color-ink)] disabled:opacity-50"
            onClick={() => setPaused((now) => !now)}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" class="size-5 fill-ink">
              <path d={paused() ? 'M5 2.5 17 10 5 17.5Z' : 'M4 3h4v14H4ZM12 3h4v14h-4Z'} />
            </svg>
          </button>
          <div aria-hidden="true" class="ml-auto grid gap-1">
            <For each={[0, 1, 2]}>
              {() => <span class="h-1.25 w-[clamp(36px,17vw,70px)] rounded-sm bg-ink" />}
            </For>
          </div>
          <EyeEmblem />
        </div>
      </div>
    </div>
  )
}

function TubeEdge() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 390 769"
      preserveAspectRatio="none"
      class="pointer-events-none absolute inset-0 size-full fill-tube"
    >
      <path
        fill-rule="evenodd"
        d="M-1-1H391V770H-1ZM46 9Q195-3 344 9 380 12 382 50 393 384 382 719 380 757 344 760 195 772 46 760 10 757 8 719-3 384 8 50 10 12 46 9Z"
      />
    </svg>
  )
}

function MutedIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" class="size-6 fill-none stroke-ink stroke-[2.5]" stroke-linecap="round" stroke-linejoin="round">
      <path class="fill-ink" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </svg>
  )
}
