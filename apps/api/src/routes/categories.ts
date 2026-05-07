import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { categories } from '../db/schema'
import { requireSuperAdmin, type AuthContext } from '../middleware/auth'
import type { AppContext } from '../index'

const route = new Hono<AppContext>()

// GET /api/categories — public
route.get('/', async (c) => {
  const db = c.get('db')
  const list = await db
    .select()
    .from(categories)
    .orderBy(categories.sortOrder, categories.id)
  return c.json({ categories: list })
})

// GET /api/categories/:slug — public
route.get('/:slug', async (c) => {
  const db = c.get('db')
  const result = await db
    .select()
    .from(categories)
    .where(eq(categories.slug, c.req.param('slug')))
    .limit(1)
  if (!result[0]) return c.json({ error: 'category not found' }, 404)
  return c.json({ category: result[0] })
})

// POST /api/categories — admin only
const adminRoute = new Hono<AuthContext>()

adminRoute.post('/', requireSuperAdmin, async (c) => {
  const body = await c.req.json<{
    name: string
    slug: string
    description?: string
    sortOrder?: number
  }>()

  if (!body.name || !body.slug) {
    return c.json({ error: 'name and slug are required' }, 400)
  }
  if (!/^[a-z0-9-]+$/.test(body.slug)) {
    return c.json({ error: 'slug must be lowercase alphanumeric with hyphens' }, 400)
  }

  const db = c.get('db')
  try {
    const result = await db
      .insert(categories)
      .values({
        name: body.name,
        slug: body.slug,
        description: body.description ?? null,
        sortOrder: body.sortOrder ?? 0,
      })
      .returning()
    return c.json({ category: result[0] }, 201)
  } catch {
    return c.json({ error: 'slug already exists' }, 409)
  }
})

// PATCH /api/categories/:id — admin only
adminRoute.patch('/:id', requireSuperAdmin, async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const body = await c.req.json<{
    name?: string
    description?: string
    rules?: string
    sortOrder?: number
  }>()

  const db = c.get('db')
  const result = await db
    .update(categories)
    .set(body)
    .where(eq(categories.id, id))
    .returning()

  if (!result[0]) return c.json({ error: 'category not found' }, 404)
  return c.json({ category: result[0] })
})

route.route('/', adminRoute)
export default route
