import { useLocation, useNavigate } from '@solidjs/router'
import { Errored, Loading, Show, createMemo, createSignal } from 'solid-js'
import { applyMarks } from '~/lib/shopping'
import { getShopping } from '../api'
import { NewDishFlow } from '../pages/NewDish'
import { pendingMarks } from '../sync'
import { Sheet } from './Sheet'

// paths はそのタブを今いるタブとして光らせる URL の頭。料理の一覧・詳細は予定から開くので予定のタブにする
const PLAN_PATHS = ['/', '/settings', '/dishes']
const SHOPPING_PATHS = ['/shopping']

const matches = (pathname: string, path: string) =>
  path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`)

// 買い物のタブに、まだ買っていない物の数を出す(端末に貯めた印も重ねる)
function ShoppingCount(props: { items: () => Awaited<ReturnType<typeof getShopping>>['items'] }) {
  const left = () => applyMarks(props.items(), pendingMarks()).filter((i) => i.checkedAt === null).length
  return (
    <Show when={left() > 0}>
      <span
        class="absolute -right-2.5 -top-1 min-w-5 rounded-full bg-brand-600 px-1 text-center text-[11px] font-bold leading-5 text-white"
        data-shopping-count
      >
        {left()}
      </span>
    </Show>
  )
}

const tabClass = (active: boolean) => [
  'flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-xs',
  active ? 'font-semibold text-brand-600' : 'text-stone-500',
]

// 下のタブは「予定 / ＋ / 買い物」。真ん中の丸い「＋」で料理の登録が下から出る
export function TabBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const active = (paths: readonly string[]) => paths.some((p) => matches(location.pathname, p))
  // 読み込みはタブの外で始め、数字を出す所だけが待つ
  const shopping = createMemo(() => getShopping())
  const [registering, setRegistering] = createSignal(false)
  return (
    <nav class="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur [view-transition-name:tab-bar]">
      <ul class="mx-auto grid max-w-xl grid-cols-3 items-end">
        <li>
          <a href="/" aria-current={active(PLAN_PATHS) ? 'page' : undefined} class={tabClass(active(PLAN_PATHS))}>
            <span class="text-xl leading-none" aria-hidden="true">
              ☀
            </span>
            予定
          </a>
        </li>
        <li class="flex justify-center">
          <button
            type="button"
            aria-label="料理を登録"
            data-register-dish
            class="-mt-5 mb-1.5 flex size-16 items-center justify-center rounded-full bg-brand-600 text-4xl leading-none text-white shadow-lg ring-4 ring-white active:bg-brand-700"
            onClick={() => setRegistering(true)}
          >
            <span aria-hidden="true">＋</span>
          </button>
        </li>
        <li>
          <a
            href="/shopping"
            aria-current={active(SHOPPING_PATHS) ? 'page' : undefined}
            class={tabClass(active(SHOPPING_PATHS))}
          >
            <span class="relative text-xl leading-none" aria-hidden="true">
              ✓
              <Errored fallback={null}>
                <Loading fallback={null}>
                  <ShoppingCount items={() => shopping().items} />
                </Loading>
              </Errored>
            </span>
            買い物
          </a>
        </li>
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
