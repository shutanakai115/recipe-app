import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/solid-start/plugin/vite'
import viteSolid from '@solidjs/vite-plugin'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  server: {
    port: 3210,
    strictPort: true,
  },
  resolve: {
    tsconfigPaths: true,
  },
  environments: {
    // 事前バンドルに solid-js の写しが入ると、SSR で Solid が2つ動いて lazy() が落ちる
    ssr: {
      optimizeDeps: {
        exclude: ['solid-js', '@solidjs/web', '@solidjs/meta', '@tanstack/solid-router', '@tanstack/solid-start'],
      },
    },
  },
  plugins: [
    tailwindcss(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart(),
    viteSolid({ ssr: true }),
  ],
})
