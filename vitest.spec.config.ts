import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { include: ['src/lib/members.test.ts', 'src/lib/members.spec.test.ts', 'src/lib/meals.spec.test.ts'] } })
