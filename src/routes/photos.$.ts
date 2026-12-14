import { createFileRoute } from '@tanstack/solid-router'
import { handleGetPhoto } from '~/server/photos'

export const Route = createFileRoute('/photos/$')({
  server: {
    handlers: {
      GET: ({ request, params }) => handleGetPhoto(request, params._splat ?? ''),
    },
  },
})
