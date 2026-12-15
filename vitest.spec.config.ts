import { defineConfig } from 'vitest/config'

// 変異テスト用: 変異させるファイルのテストだけを流す
export default defineConfig({ test: { include: ['src/lib/members.test.ts', 'src/lib/members.spec.test.ts'] } })
