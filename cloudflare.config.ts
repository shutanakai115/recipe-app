import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'jisui-log',
    compatibilityDate: '2026-11-01',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: 'src/worker/index.ts',
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*', '/photos/*'],
    },
    env: {
      DB: bindings.d1({
        name: 'jisui-log',
        id: '7c750005-c621-4dcc-8ea4-82528063ecd8',
      }),
      PHOTOS: bindings.r2({
        name: 'jisui-log-photos',
      }),
      // remote: local dev also calls the real Workers AI and spends Neurons
      AI: bindings.ai({
        dev: { remote: true },
      }),
    },
  },
})
