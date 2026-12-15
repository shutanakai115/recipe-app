import { useLocation, useNavigate } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { Errored, Loading, Show, createMemo, createSignal } from 'solid-js'
import { shoppingRows } from '~/lib/shopping'
import { getShopping } from '../api'
import { NewDishFlow } from '../pages/NewDish'
import { shoppingRange } from '../shopping-range'
import { pendingMarks } from '../sync'
import { Icon, type IconName } from './Icon'
import { Sheet } from './Sheet'

const matches = (pathname: string, path: string) =>
  path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`)

function ShoppingCount(props: { data: () => Awaited<ReturnType<typeof getShopping>> }) {
  const left = () => shoppingRows(props.data(), pendingMarks(), shoppingRange()).filter((r) => r.state === 'need').length
  return (
    <Show when={left() > 0}>
      <span
        class="absolute -right-3 -top-1.5 min-w-5 rounded-full bg-brand-600 px-1 text-center text-[11px] font-bold leading-5 text-white"
        data-shopping-count
      >
        {left()}
      </span>
    </Show>
  )
}

function Tab(props: { href: string; label: string; icon: IconName; paths: string[]; children?: JSX.Element }) {
  const location = useLocation()
  const active = () => props.paths.some((p) => matches(location.pathname, p))
  return (
    <li>
      <a
        href={props.href}
        aria-current={active() ? 'page' : undefined}
        class={[
          'flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-[11px]',
          active() ? 'font-semibold text-brand-600' : 'text-stone-500',
        ]}
      >
        <span class="relative">
          <Icon name={props.icon} class="size-6" />
          {props.children}
        </span>
        {props.label}
      </a>
    </li>
  )
}

export function TabBar() {
  const navigate = useNavigate()
  const shopping = createMemo(() => getShopping())
  const [registering, setRegistering] = createSignal(false)
  return (
    <nav class="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur [view-transition-name:tab-bar]">
      <ul class="mx-auto grid max-w-xl grid-cols-5 items-end">
        <Tab href="/" label="予定" icon="calendar" paths={['/']} />
        <Tab href="/dishes" label="料理" icon="utensils" paths={['/dishes']} />
        <li class="flex justify-center">
          <button
            type="button"
            aria-label="料理を登録"
            data-register-dish
            class="-mt-5 mb-1.5 flex size-16 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg ring-4 ring-white active:bg-brand-700"
            onClick={() => setRegistering(true)}
          >
            <Icon name="plus" class="size-8" />
          </button>
        </li>
        <Tab href="/shopping" label="買い物" icon="cart" paths={['/shopping']}>
          <Errored fallback={null}>
            <Loading fallback={null}>
              <ShoppingCount data={() => shopping()} />
            </Loading>
          </Errored>
        </Tab>
        <Tab href="/settings" label="設定" icon="settings" paths={['/settings']} />
      </ul>
      <Show when={registering()}>
        <Sheet title="料理を登録" onClose={() => setRegistering(false)}>
          <NewDishFlow
            sharedUrl=""
            onFinish={(to) => {
              setRegistering(false)
              navigate(to)
            }}
          />
        </Sheet>
      </Show>
    </nav>
  )
}
