import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['scripts/migration-check/compare.test.ts'],
  },
})
