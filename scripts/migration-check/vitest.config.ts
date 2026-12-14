import { defineConfig } from 'vitest/config'

// pnpm db:check-migration からだけ流す(いつもの pnpm test には入れない。.wrangler/migcheck の書き出しが要る)
export default defineConfig({
  test: {
    include: ['scripts/migration-check/compare.test.ts'],
  },
})
