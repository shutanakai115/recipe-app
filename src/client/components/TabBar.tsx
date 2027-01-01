import { useLocation, useNavigate } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { Errored, Loading, Show, createMemo } from 'solid-js'
import { localToday } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { MEAL_SLOT_NAMES } from '~/lib/meal-slots'
import { placeDay } from '~/lib/place-day'
import { shoppingRows } from '~/lib/shopping'
import { getShopping, showDone } from '../api'
import { shoppingRange } from '../shopping-range'
import { closePlacing, panRoom, pickFromRoom, placing, visitCounter } from '../room/motion'
import type { RoomTab } from '../room/scene'
import { pendingMarks } from '../sync'
import { onAir, snow } from '../tv'
import { Icon, type IconName } from './Icon'
import { PlaceDishSheet, shortDay } from './PlaceDishSheet'

const matches = (pathname: string, path: string) =>
  path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`)

const ROOM_TABS = ['/', '/dishes', '/shopping', '/settings'] as const satisfies readonly RoomTab[]
export const roomTabOf = (pathname: string) => ROOM_TABS.find((tab) => matches(pathname, tab))

export const dayToPlace = (location: { pathname: string; search: string }) =>
  placeDay(location.pathname, Object.fromEntries(new URLSearchParams(location.search)), localToday())

function ShoppingCount(props: { data: () => Awaited<ReturnType<typeof getShopping>> }) {
  const left = () => shoppingRows(props.data(), pendingMarks(), shoppingRange()).filter((r) => r.state === 'need').length
  return (
    <Show when={left() > 0}>
      <span
        class="absolute -right-2 -top-2 min-w-4.5 rounded-full border-[1.5px] border-ink bg-accent px-1 text-center text-[10px] leading-3.75 font-black text-surface"
        data-shopping-count
      >
        {left()}
      </span>
    </Show>
  )
}

function Tab(props: { href: RoomTab; label: string; icon: IconName; paths: string[]; children?: JSX.Element }) {
  const location = useLocation()
  const navigate = useNavigate()
  const active = () => props.paths.some((p) => matches(location.pathname, p))
  const panBeforeRouterSeesClick = (link: HTMLAnchorElement) =>
    link.addEventListener('click', (event) => {
      if (pickFromRoom(props.href)) return event.preventDefault()
      const from = roomTabOf(location.pathname)
      if (!from || from === props.href || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return
      event.preventDefault()
      panRoom(from, props.href, () => navigate(props.href))
    })
  return (
    <li>
      <a
        ref={panBeforeRouterSeesClick}
        href={props.href}
        aria-current={active() ? 'page' : undefined}
        class="flex min-h-15 flex-col items-center gap-0.5 pt-2 pb-1 text-[10px] font-bold text-ink"
      >
        <span
          class={[
            'relative flex rounded-full border-2 px-3 py-0.5',
            active() ? 'border-ink bg-accent text-surface' : 'border-transparent',
          ]}
        >
          <Icon name={props.icon} class={active() ? 'size-5.5 [stroke-width:2.4]' : 'size-5.5 opacity-60 [stroke-width:2.4]'} />
          {props.children}
        </span>
        <span class={active() ? '' : 'opacity-60'}>{props.label}</span>
      </a>
    </li>
  )
}

export function TabBar() {
  const location = useLocation()
  const shopping = createMemo(() => getShopping())
  const offAir = () => !onAir(location.pathname)
  const addToPlan = () => {
    if (pickFromRoom('place')) return
    visitCounter(roomTabOf(location.pathname), dayToPlace(location))
  }
  return (
    <nav
      data-tab-bar
      inert={offAir() ? undefined : true}
      class={[
        'fixed inset-x-0 bottom-0 border-t-[2.5px] border-ink bg-surface pb-[env(safe-area-inset-bottom)] transition-transform duration-380 ease-[cubic-bezier(.4,0,.2,1)] [view-transition-name:tab-bar] motion-reduce:transition-none',
        offAir() ? 'delay-120' : 'translate-y-[110%]',
        offAir() && snow() === 0 ? 'z-20' : 'z-[27]',
      ]}
    >
      <ul class="mx-auto grid max-w-xl grid-cols-5 items-start">
        <Tab href="/" label="予定" icon="calendar" paths={['/']} />
        <Tab href="/dishes" label="料理" icon="bookmark" paths={['/dishes']} />
        <li class="flex justify-center">
          <button
            type="button"
            aria-label="献立に追加"
            data-add-to-plan
            class="-mt-3.5 flex size-13 items-center justify-center rounded-full border-[2.5px] border-ink bg-highlight text-ink shadow-hard active:brightness-95"
            onClick={addToPlan}
          >
            <Icon name="plus" class="size-6.5 [stroke-width:3]" />
          </button>
        </li>
        <Tab href="/shopping" label="買い物" icon="bag" paths={['/shopping']}>
          <Errored fallback={null}>
            <Loading fallback={null}>
              <ShoppingCount data={() => shopping()} />
            </Loading>
          </Errored>
        </Tab>
        <Tab href="/settings" label="設定" icon="sliders" paths={['/settings']} />
      </ul>
      <Show when={placing()} keyed>
        {(open) => (
          <PlaceDishSheet
            date={open.day}
            pickDay
            inRoom={open.inRoom}
            onClose={closePlacing}
            onPlaced={(placed) =>
              showDone(
                `「${dishLabel(placed.name)}」を${shortDay(placed.date, localToday())}の${MEAL_SLOT_NAMES[placed.meal]}に${placed.cooked ? '記録' : '追加'}しました`,
              )
            }
          />
        )}
      </Show>
    </nav>
  )
}
