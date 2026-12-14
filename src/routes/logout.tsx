import { createFileRoute } from '@tanstack/solid-router'
import { handleLogout } from '~/server/login'

export const Route = createFileRoute('/logout')({
  server: {
    handlers: {
      POST: () => handleLogout(),
    },
  },
})
