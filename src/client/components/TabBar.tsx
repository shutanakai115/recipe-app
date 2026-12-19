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
        class="absolute -right-2 -top-2 min-w-4.5 rounded-full border-[1.5px] border-ink bg-accent px-1 text-center text-[10px] leading-3.75 font-black text-surface"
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
  const navigate = useNavigate()
  const shopping = createMemo(() => getShopping())
  const [registering, setRegistering] = createSignal(false)
  return (
    <nav class="fixed inset-x-0 bottom-0 z-20 border-t-[2.5px] border-ink bg-surface pb-[env(safe-area-inset-bottom)] [view-transition-name:tab-bar]">
      <ul class="mx-auto grid max-w-xl grid-cols-5 items-start">
        <Tab href="/" label="予定" icon="calendar" paths={['/']} />
        <Tab href="/dishes" label="料理" icon="bookmark" paths={['/dishes']} />
        <li class="flex justify-center">
          <button
            type="button"
            aria-label="料理を登録"
            data-register-dish
            class="-mt-3.5 flex size-13 items-center justify-center rounded-full border-[2.5px] border-ink bg-highlight text-ink shadow-hard active:brightness-95"
            onClick={() => setRegistering(true)}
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
