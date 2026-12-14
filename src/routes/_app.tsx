import { Outlet, createFileRoute, redirect } from '@tanstack/solid-router'
import { TabBar } from '~/components/TabBar'
import { getSession } from '~/fns/session'

export const Route = createFileRoute('/_app')({
  beforeLoad: async () => {
    const household = await getSession()
    if (!household) throw redirect({ to: '/login' })
    return { household }
  },
  component: AppLayout,
})

function AppLayout() {
  return (
    <div class="mx-auto min-h-dvh max-w-xl pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
      <Outlet />
      <TabBar />
    </div>
  )
}
