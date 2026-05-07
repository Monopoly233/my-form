import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { siteSettings } from '../db/schema'
import { requireSuperAdmin, type AuthContext } from '../middleware/auth'
import type { AppContext } from '../index'

const route = new Hono<AppContext>()

// GET /api/settings — public
route.get('/', async (c) => {
  const db = c.get('db')
  const rows = await db.select().from(siteSettings)
  const settings: Record<string, string> = {}
  for (const row of rows) settings[row.key] = row.value
  return c.json({ settings })
})

// PATCH /api/settings — superadmin only
const adminRoute = new Hono<AuthContext>()
adminRoute.patch('/', requireSuperAdmin, async (c) => {
  const body = await c.req.json<Record<string, string>>()
  const db = c.get('db')

  const allowed = ['home_title', 'home_description']
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) continue
    const value = String(body[key]).trim()
    await db
      .insert(siteSettings)
      .values({ key, value })
      .onConflictDoUpdate({ target: siteSettings.key, set: { value } })
  }

  const rows = await db.select().from(siteSettings)
  const settings: Record<string, string> = {}
  for (const row of rows) settings[row.key] = row.value
  return c.json({ settings })
})

route.route('/', adminRoute)
export default route
