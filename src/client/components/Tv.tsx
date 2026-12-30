import { useLocation } from '@solidjs/router'
import { For } from 'solid-js'
import { onAir, snow, snowHeld, tuned } from '../tv'

export function TvSnow() {
  return (
    <div
      aria-hidden="true"
      class={[
        'tv-snow fixed inset-0 z-[26] mx-auto max-w-xl',
        snowHeld() ? '' : 'transition-opacity duration-90 ease-linear',
        snow() === 1 ? '' : 'pointer-events-none',
        snow() === 0 ? '[animation-play-state:paused]' : '',
      ]}
      style={{ opacity: String(snow()) }}
      data-tv-snow={snow() > 0 ? '' : undefined}
    />
  )
}

const knobAngle = (number: number, count: number) => {
  const step = count > 1 ? Math.min(70, 240 / (count - 1)) : 0
  return (number - 1 - (count - 1) / 2) * step
}

export function TvPanel() {
  const location = useLocation()
  const on = () => onAir(location.pathname)
  const channel = () => tuned()?.channel
  return (
    <div
      inert={!on()}
      class={[
        'fixed inset-x-0 bottom-0 z-[27] border-t-[3px] border-ink bg-done pb-[env(safe-area-inset-bottom)] transition-transform duration-380 ease-[cubic-bezier(.4,0,.2,1)] motion-reduce:transition-none',
        on() ? 'translate-y-0 delay-120' : 'translate-y-[110%]',
      ]}
      data-tv-panel={on() ? 'on' : 'off'}
    >
      <div class="mx-auto flex h-18 max-w-xl items-center gap-3 px-4">
        <p
          class="min-w-12.5 rounded-lg bg-ink px-2 py-0.5 text-center font-display text-2xl leading-tight text-highlight tabular-nums"
          data-tv-channel
        >
          <span class="sr-only">チャンネル</span>
          {channel()?.number ?? '-'}
        </p>
        <div class="flex flex-col items-center gap-px">
          <button
            type="button"
            aria-label={channel() ? `チャンネルを${channel()!.next}に変える` : 'チャンネル'}
            disabled={!tuned()?.turn}
            class="relative size-13.5 rounded-full border-[2.5px] border-ink bg-wall shadow-[0_3px_0_var(--color-ink)] active:translate-y-px active:shadow-[0_2px_0_var(--color-ink)]"
            onClick={() => tuned()?.turn?.(1)}
            data-tv-knob
          >
            <span
              aria-hidden="true"
              class="absolute inset-0 transition-transform duration-250 ease-out motion-reduce:transition-none"
              style={{ transform: `rotate(${channel() ? knobAngle(channel()!.number, channel()!.count) : 0}deg)` }}
            >
              <span class="absolute top-1 left-1/2 -ml-0.5 h-4 w-1 rounded-sm bg-ink" />
            </span>
          </button>
          <span class="text-[9px] font-black text-ink">チャンネル</span>
        </div>
        <div aria-hidden="true" class="ml-auto flex flex-col gap-1">
          <For each={[0, 1, 2]}>{() => <span class="block h-1.25 w-17.5 rounded-sm bg-ink" />}</For>
        </div>
        <EyeEmblem />
      </div>
    </div>
  )
}

function EyeEmblem() {
  return (
    <svg aria-hidden="true" viewBox="0 0 30 30" class="size-7.5 shrink-0">
      <circle cx="15" cy="15" r="13.5" class="fill-accent stroke-ink" stroke-width="2.5" />
      <path d="M6 15 Q15 8 24 15 Q15 22 6 15Z" class="fill-surface stroke-ink" stroke-width="1.5" />
      <circle cx="16.5" cy="15" r="2.6" class="fill-ink" />
    </svg>
  )
}
