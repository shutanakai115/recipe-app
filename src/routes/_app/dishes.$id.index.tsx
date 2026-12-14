import { createFileRoute } from '@tanstack/solid-router'

export const Route = createFileRoute('/_app/dishes/$id/')({
  component: () => <p class="p-6">詳細</p>,
})
