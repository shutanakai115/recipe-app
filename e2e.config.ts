import { claudeCode } from '@e2e-dev/acp'
import { web } from '@e2e-dev/web'
import type { E2EConfig } from 'e2e'

export default {
  targets: [
    {
      name: 'iphone',
      engine: web({ viewport: { width: 390, height: 844 } }),
      app: {
        url: 'http://127.0.0.1:0',
        command: {
          // e2e does not pass the runner's env to the app; CI=true keeps the AI binding local (no Cloudflare login there)
          executable: 'env',
          args: ['CI=true', 'pnpm', 'exec', 'vite', 'dev', '--host', '127.0.0.1', '--port', '{port}', '--strictPort'],
          log: '.e2e/logs/app.log',
        },
      },
    },
  ],
  agents: { default: { executor: claudeCode({ model: 'sonnet' }) } },
} satisfies E2EConfig
