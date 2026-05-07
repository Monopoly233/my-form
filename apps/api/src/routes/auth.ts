import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { users } from '../db/schema'
import { hashPassword, verifyPassword, signJwt } from '../services/auth'
import { requireAuth, type AuthContext } from '../middleware/auth'
import type { AppContext } from '../index'

const route = new Hono<AppContext>()

async function verifyTurnstile(token: string, secret: string, ip: string): Promise<boolean> {
  // Skip verification for test/dev secret
  if (secret === '1x0000000000000000000000000000000AA') return true
  const form = new FormData()
  form.append('secret', secret)
  form.append('response', token)
  form.append('remoteip', ip)
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
  })
  const data = await res.json<{ success: boolean }>()
  return data.success === true
}

// POST /api/auth/register
route.post('/register', async (c) => {
  const body = await c.req.json<{ email: string; username: string; password: string; turnstileToken?: string }>()

  if (!body.email || !body.username || !body.password) {
    return c.json({ error: 'email, username and password are required' }, 400)
  }
  if (body.password.length < 8) {
    return c.json({ error: 'password must be at least 8 characters' }, 400)
  }

  const ip = c.req.header('CF-Connecting-IP') ?? c.req.header('X-Forwarded-For') ?? ''
  const turnstileOk = await verifyTurnstile(body.turnstileToken ?? '', c.env.TURNSTILE_SECRET, ip)
  if (!turnstileOk) return c.json({ error: '人机验证失败，请重试' }, 400)

  if (!/^[a-zA-Z0-9_]{3,20}$/.test(body.username)) {
    return c.json({ error: 'username must be 3-20 alphanumeric characters or underscores' }, 400)
  }

  const db = c.get('db')

  // Check duplicates
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, body.email))
    .limit(1)
  if (existing.length > 0) {
    return c.json({ error: 'email or username already registered' }, 409)
  }

  const existingUsername = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, body.username))
    .limit(1)
  if (existingUsername.length > 0) {
    return c.json({ error: 'username already taken' }, 409)
  }

  const passwordHash = await hashPassword(body.password)

  const result = await db
    .insert(users)
    .values({ email: body.email, username: body.username, passwordHash })
    .returning({
      id: users.id,
      email: users.email,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      role: users.role,
      createdAt: users.createdAt,
    })

  const user = result[0]
  const token = await signJwt({ sub: user.id, role: user.role }, c.env.JWT_SECRET)

  return c.json({ user, token }, 201)
})

// POST /api/auth/login
route.post('/login', async (c) => {
  const body = await c.req.json<{ email: string; password: string; turnstileToken?: string }>()

  if (!body.email || !body.password) {
    return c.json({ error: 'email and password are required' }, 400)
  }

  const ip = c.req.header('CF-Connecting-IP') ?? c.req.header('X-Forwarded-For') ?? ''
  const turnstileOk = await verifyTurnstile(body.turnstileToken ?? '', c.env.TURNSTILE_SECRET, ip)
  if (!turnstileOk) return c.json({ error: '人机验证失败，请重试' }, 400)

  const db = c.get('db')
  const result = await db
    .select()
    .from(users)
    .where(eq(users.email, body.email))
    .limit(1)

  const user = result[0]
  if (!user) {
    return c.json({ error: 'invalid credentials' }, 401)
  }
  if (user.isBanned) {
    return c.json({ error: 'account is banned' }, 403)
  }

  const ok = await verifyPassword(body.password, user.passwordHash)
  if (!ok) {
    return c.json({ error: 'invalid credentials' }, 401)
  }

  const token = await signJwt({ sub: user.id, role: user.role }, c.env.JWT_SECRET)

  return c.json({
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      role: user.role,
      createdAt: user.createdAt,
    },
    token,
  })
})

// GET /api/auth/me  (protected)
const meRoute = new Hono<AuthContext>()
meRoute.get('/me', requireAuth, async (c) => {
  const db = c.get('db')
  const { sub } = c.get('jwtPayload')

  const result = await db
    .select({
      id: users.id,
      email: users.email,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, sub))
    .limit(1)

  if (!result[0]) return c.json({ error: 'user not found' }, 404)
  return c.json({ user: result[0] })
})

route.route('/', meRoute)

export default route
