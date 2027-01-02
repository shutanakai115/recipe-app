import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { photoFileRoutes } from './photos'
import { chefRoutes, openRoutes } from './routes/chef'
import { dishRoutes } from './routes/dishes'
import { higeRoutes } from './routes/hige'
import { inviteRoutes, meRoutes, sessionRoutes } from './routes/devices'
import { householdRoutes } from './routes/household'
import { joinRoutes } from './routes/join'
import { dayRoutes, logRoutes } from './routes/logs'
import { mealRoutes } from './routes/meals'
import { memberRoutes } from './routes/members'
import { planRoutes } from './routes/plans'
import { importRoutes } from './routes/recipe-import'
import { shoppingRoutes } from './routes/shopping'
import { tagRoutes } from './routes/tags'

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
  .route('/api/household', householdRoutes)
  .route('/api/dishes', dishRoutes)
  .route('/api/days', dayRoutes)
  .route('/api/logs', logRoutes)
  .route('/api/plans', planRoutes)
  .route('/api/meals', mealRoutes)
  .route('/api/shopping', shoppingRoutes)
  .route('/api/tags', tagRoutes)
  .route('/api/import', importRoutes)
  .route('/api/chef', chefRoutes)
  .route('/api/opens', openRoutes)
  .route('/photos', photoFileRoutes)
  .route('/cook/hige', higeRoutes)

app.notFound((c) => c.json({ ok: false as const, error: '見つかりませんでした' }, 404))
app.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse()
  console.error(error)
  return c.json({ ok: false as const, error: 'サーバーでうまくいきませんでした' }, 500)
})

export type AppType = typeof app

export default app
