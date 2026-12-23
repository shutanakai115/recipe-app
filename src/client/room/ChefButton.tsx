import { useLocation } from '@solidjs/router'
import { Show } from 'solid-js'
import { ChefPlaceholder } from '../components/Studio'
import { roomTabOf } from '../components/TabBar'
import { pullToRoom, roomMotion } from './motion'

export function ChefButton() {
  const location = useLocation()
  return (
    <Show when={!roomMotion()}>
      <button
        type="button"
        aria-label="シェフの部屋を見る"
        class="fixed right-[max(0.75rem,calc((100vw-36rem)/2+0.75rem))] bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[16] flex size-14 items-end justify-center overflow-hidden rounded-full border-[2.5px] border-ink bg-surface shadow-hard active:brightness-95"
        onClick={() => pullToRoom(roomTabOf(location.pathname))}
        data-chef-button
      >
        <ChefPlaceholder class="h-12 w-10" />
      </button>
    </Show>
  )
}
