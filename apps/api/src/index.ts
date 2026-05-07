import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { createDb } from './db'
import healthRoute from './routes/health'
import authRoute from './routes/auth'
import usersRoute from './routes/users'
import categoriesRoute from './routes/categories'
import threadsRoute from './routes/threads'
import postsRoute from './routes/posts'
import reactionsRoute from './routes/reactions'
import notificationsRoute from './routes/notifications'
import searchRoute from './routes/search'
import reportsRoute from './routes/reports'
import adminRoute from './routes/admin'
import uploadRoute from './routes/upload'
import r2proxyRoute from './routes/r2proxy'
import settingsRoute from './routes/settings'

export type Env = {
  DB: D1Database
  BUCKET: R2Bucket
  CORS_ORIGIN: string
  JWT_SECRET: string
  ENVIRONMENT: string
  TURNSTILE_SECRET: string
}

export type AppContext = {
  Bindings: Env
  Variables: {
    db: ReturnType<typeof createDb>
  }
}

const app = new Hono<AppContext>()

// Middleware
app.use('*', logger())
app.use('/api/*', async (c, next) => {
  const corsOrigin = c.env.CORS_ORIGIN || 'http://localhost:5173'
  return cors({ origin: corsOrigin, credentials: true })(c, next)
})
app.use('/api/*', async (c, next) => {
  await next()
  c.res.headers.set('X-Content-Type-Options', 'nosniff')
  c.res.headers.set('X-Frame-Options', 'DENY')
  c.res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  c.res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
})

// Inject DB into context
app.use('*', async (c, next) => {
  c.set('db', createDb(c.env.DB))
  await next()
})

// Routes
app.route('/api', healthRoute)
app.route('/api/auth', authRoute)
app.route('/api/users', usersRoute)
app.route('/api/categories', categoriesRoute)
app.route('/api/threads', threadsRoute)
app.route('/api/posts', postsRoute)
app.route('/api/reactions', reactionsRoute)
app.route('/api/notifications', notificationsRoute)
app.route('/api/search', searchRoute)
app.route('/api/reports', reportsRoute)
app.route('/api/admin', adminRoute)
app.route('/api/upload', uploadRoute)
app.route('/api/r2', r2proxyRoute)
app.route('/api/settings', settingsRoute)

// 404
app.notFound((c) => c.json({ error: 'Not Found' }, 404))

// Error handler
app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'Internal Server Error' }, 500)
})

export default app
