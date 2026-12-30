import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import viteSolid from '@solidjs/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const hasCloudflareLogin = !process.env.CI

export default defineConfig({
  server: {
    port: 3210,
    strictPort: true,
  },
  resolve: {
    tsconfigPaths: true,
  },
  environments: {
    client: { build: { rollupOptions: { input: { index: 'index.html', hige: 'cook/hige.html' } } } },
  },
  plugins: [
    tailwindcss(),
    cloudflare({ remoteBindings: hasCloudflareLogin }),
    viteSolid(),
    ...VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['apple-touch-icon.png', 'favicon.ico', 'favicon.svg'],
      manifest: {
        name: 'じすいログ',
        short_name: 'じすいログ',
        description: '2人で作った料理を記録して、次の献立を選ぶ',
        lang: 'ja',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#fafaf9',
        theme_color: '#d66e34',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webp,webmanifest}'],
        globIgnores: ['cook/**', 'assets/hige-*'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/photos\//, /^\/cook\/hige/],
        runtimeCaching: [
          {
            urlPattern: ({ url, request, sameOrigin }) =>
              sameOrigin &&
              request.method === 'GET' &&
              url.pathname.startsWith('/api/') &&
              !url.pathname.startsWith('/api/join'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api',
              networkTimeoutSeconds: 5,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/photos/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'photos',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 500, maxAgeSeconds: 365 * 24 * 60 * 60 },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'font-css' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'font-files',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 300, maxAgeSeconds: 365 * 24 * 60 * 60 },
            },
          },
        ],
      },
    }).map((plugin) => ({
      ...plugin,
      applyToEnvironment: (env: { name: string }) => env.name === 'client',
    })),
  ],
})
