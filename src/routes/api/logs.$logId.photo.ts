import { createFileRoute } from '@tanstack/solid-router'
import { handleDeletePhoto, handleUploadPhoto } from '~/server/photos'

export const Route = createFileRoute('/api/logs/$logId/photo')({
  server: {
    handlers: {
      POST: ({ request, params }) => handleUploadPhoto(request, params.logId),
      DELETE: ({ params }) => handleDeletePhoto(params.logId),
    },
  },
})
