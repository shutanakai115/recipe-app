import { createFileRoute } from '@tanstack/solid-router'

export const Route = createFileRoute('/_app/dishes/')({
  component: () => <p class="p-6">一覧</p>,
})
