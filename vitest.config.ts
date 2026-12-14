import { defineConfig } from 'vitest/config'

// 純粋関数だけをテストするので、Start や Cloudflare のプラグインは読み込まない
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
})
