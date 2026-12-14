import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { photoFileRoutes } from './photos'
import { dishRoutes } from './routes/dishes'
import { inviteRoutes, meRoutes, sessionRoutes } from './routes/devices'
import { joinRoutes } from './routes/join'
import { dayRoutes, logRoutes, recordRoutes } from './routes/logs'
import { memberRoutes } from './routes/members'
import { planRoutes } from './routes/plans'
import { shoppingRoutes } from './routes/shopping'
import { todayRoutes } from './routes/today'

// 静的アセット(SPA)は Workers static assets が出し、/api/* と /photos/* だけがここに来る(wrangler.jsonc の run_worker_first)。
// 子のアプリの use() は付けた prefix の下にしか効かないので、prefix は重ねない
const app = new Hono()
  .use('/api/*', async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-store')
  })
  .route('/api/join', joinRoutes)
  .route('/api/me', meRoutes)
  .route('/api/sessions', sessionRoutes)
  .route('/api/invites', inviteRoutes)
  .route('/api/members', memberRoutes)
  .route('/api/dishes', dishRoutes)
  .route('/api/record', recordRoutes)
  .route('/api/days', dayRoutes)
  .route('/api/logs', logRoutes)
  .route('/api/plans', planRoutes)
  .route('/api/shopping', shoppingRoutes)
  .route('/api/today', todayRoutes)
  .route('/photos', photoFileRoutes)

app.notFound((c) => c.json({ ok: false as const, error: '見つかりませんでした' }, 404))
app.onError((error, c) => {
  // 読めない JSON など、Hono が投げる 4xx はそのまま返す
  if (error instanceof HTTPException) return error.getResponse()
  console.error(error)
  return c.json({ ok: false as const, error: 'サーバーでうまくいきませんでした' }, 500)
})

export type AppType = typeof app

export default app
