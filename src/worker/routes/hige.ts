import { env } from 'cloudflare:workers'
import { Hono } from 'hono'
import { frameAncestors, opensInFrame } from '~/lib/game-frame'

export const higeRoutes = new Hono().get('/', async (c) => {
  const opens = opensInFrame(c.req.header('Sec-Fetch-Dest'))
  const page = await env.ASSETS.fetch(new URL(opens ? '/cook/hige' : '/', c.req.url))
  return c.html(await page.text(), opens ? 200 : 404, {
    'Cache-Control': 'no-store',
    'Content-Security-Policy': frameAncestors(import.meta.env.DEV),
  })
})
