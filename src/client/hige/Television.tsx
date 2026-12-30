import { Show, createEffect, createSignal } from 'solid-js'
import {
  SCENE_MS,
  SWITCHED_ON,
  type Step,
  broadcastOf,
  channelOf,
  knobAngle,
  readTouch,
  sceneOf,
  stepScene,
  turnChannel,
} from '~/lib/hige-bangumi'
import { EyeEmblem } from '../components/EyeEmblem'
import { flashSnow, snow } from '../tv'
import { SceneView } from './SceneView'

export function Television() {
  const [viewing, setViewing] = createSignal(SWITCHED_ON)
  const turn = (by: Step) => flashSnow(() => setViewing((now) => turnChannel(now, by)))
  const step = (by: Step) => setViewing((now) => stepScene(now, by))
  const onScreen = () => {
    const broadcast = broadcastOf(viewing())
    const scene = sceneOf(viewing())
    return broadcast && scene && { broadcast, scene }
  }

  createEffect(viewing, () => {
    const next = setTimeout(() => step(1), SCENE_MS)
    return () => clearTimeout(next)
  })

  let pressedAt: number | null = null
  const release = (e: PointerEvent & { currentTarget: HTMLElement }) => {
    if (pressedAt === null) return
    const touch = readTouch(pressedAt, e.clientX, e.currentTarget.getBoundingClientRect())
    pressedAt = null
    if (touch.kind === 'channel') turn(touch.by)
    else step(touch.by)
  }

  return (
    <div class="tile-wall h-dvh overflow-hidden font-black">
      <div class="relative mx-auto h-full max-w-110">
        <div class="hige-step-back absolute top-3 right-2.75 bottom-[calc(14px+env(safe-area-inset-bottom))] left-2 origin-[50%_45%] rounded-[30px] border-3 border-ink bg-[#efdfc3] shadow-hard motion-reduce:animate-none">
          <div
            class="absolute inset-x-3.5 top-3.5 bottom-26 touch-pan-y overflow-hidden rounded-[26px/20px] border-3 border-ink bg-canvas select-none"
            onPointerDown={(e) => {
              if (!e.isPrimary) return
              pressedAt = e.clientX
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerUp={release}
            onPointerCancel={() => {
              pressedAt = null
            }}
            data-screen
          >
            <Show when={onScreen()} keyed>
              {(shown) => <SceneView broadcast={shown.broadcast} scene={shown.scene} />}
            </Show>
            <div
              aria-hidden="true"
              class="tv-snow pointer-events-none absolute inset-0 transition-opacity duration-90 ease-linear motion-reduce:animate-none motion-reduce:transition-none"
              style={{ opacity: String(onScreen() ? snow() : 1) }}
              data-snow={onScreen() ? undefined : ''}
            />
            <div aria-hidden="true" class="crt-screen absolute inset-0" />
          </div>
          <div class="absolute inset-x-3.5 bottom-3.5 flex h-19 items-center gap-3 rounded-[14px] border-[2.5px] border-ink bg-done px-3.5 py-1">
            <p
              class="min-w-12.5 rounded-lg bg-ink px-2 py-0.75 text-center font-display text-2xl leading-[1.1] font-normal text-highlight"
              data-channel
            >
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
            <div aria-hidden="true" class="ml-auto grid gap-1">
              <span class="h-1.25 w-[clamp(36px,17vw,70px)] rounded-sm bg-ink" />
              <span class="h-1.25 w-[clamp(36px,17vw,70px)] rounded-sm bg-ink" />
              <span class="h-1.25 w-[clamp(36px,17vw,70px)] rounded-sm bg-ink" />
            </div>
            <EyeEmblem />
          </div>
        </div>
      </div>
    </div>
  )
}
