import { useLocation } from '@solidjs/router'
import { Errored, Loading, Show, createMemo } from 'solid-js'
import { getChef } from '../api'
import { ChefPlaceholder } from '../components/Studio'
import { roomTabOf } from '../components/TabBar'
import { pullToRoom, roomMotion } from './motion'

function SceneWaiting() {
  const chef = createMemo(() => getChef())
  const first = () => chef().scenes[0]
  return (
    <Show when={first()}>
      {(scene) => (
        <span
          aria-hidden="true"
          class="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full border-2 border-ink bg-accent"
          data-scene-waiting={scene().kind}
        >
          <svg viewBox="0 0 24 24" class="size-4" fill="var(--color-surface)">
            <path d="M12 2.5l2.6 6 6.4.6-4.9 4.2 1.5 6.3L12 16.2l-5.6 3.4 1.5-6.3L3 9.1l6.4-.6z" />
          </svg>
        </span>
      )}
    </Show>
  )
}

export function ChefButton() {
  const location = useLocation()
  return (
    <Show when={!roomMotion()}>
      <button
        type="button"
        aria-label="シェフの部屋を見る"
        class="fixed right-[max(0.75rem,calc((100vw-36rem)/2+0.75rem))] bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[16] size-14 rounded-full border-[2.5px] border-ink bg-surface shadow-hard active:brightness-95"
        onClick={() => pullToRoom(roomTabOf(location.pathname))}
        data-chef-button
      >
        <span class="flex size-full items-end justify-center overflow-hidden rounded-full">
          <ChefPlaceholder class="h-12 w-10" />
        </span>
        <Errored fallback={null}>
          <Loading fallback={null}>
            <SceneWaiting />
          </Loading>
        </Errored>
      </button>
    </Show>
  )
}
