import { Hono } from 'hono'
import { eq, sql, or, like, desc } from 'drizzle-orm'
import { sql as rawSql } from 'drizzle-orm'
import { users, threads, posts, categories, categoryModerators } from '../db/schema'
import { requireSuperAdmin, type AuthContext } from '../middleware/auth'

const route = new Hono<AuthContext>()

route.use('*', requireSuperAdmin)

// GET /api/admin/stats
route.get('/stats', async (c) => {
  const db = c.get('db')
  const [userCount, threadCount, postCount] = await Promise.all([
    db.select({ count: sql<number>`COUNT(*)` }).from(users),
    db.select({ count: sql<number>`COUNT(*)` }).from(threads),
    db.select({ count: sql<number>`COUNT(*)` }).from(posts).where(eq(posts.isDeleted, false)),
  ])
  return c.json({
    users: userCount[0].count,
    threads: threadCount[0].count,
    posts: postCount[0].count,
  })
})

// GET /api/admin/users?page=&search=
route.get('/users', async (c) => {
  const page = Math.max(1, Number(c.req.query('page') || 1))
  const limit = Math.min(50, Math.max(1, Number(c.req.query('limit') || 20)))
  const offset = (page - 1) * limit
  const search = c.req.query('search')?.trim()

  const db = c.get('db')
  const where = search
    ? or(like(users.username, `%${search}%`), like(users.email, `%${search}%`))
    : undefined

  const [list, countResult] = await Promise.all([
    db
      .select({
        id: users.id,
        email: users.email,
        username: users.username,
        role: users.role,
        is_banned: users.isBanned,
        created_at: users.createdAt,
        thread_count: sql<number>`(SELECT COUNT(*) FROM ${threads} WHERE user_id = ${users.id})`,
        post_count: sql<number>`(SELECT COUNT(*) FROM ${posts} WHERE user_id = ${users.id} AND is_deleted = 0)`,
      })
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`COUNT(*)` }).from(users).where(where),
  ])

  return c.json({
    users: list,
    pagination: { page, limit, total: countResult[0].count, totalPages: Math.ceil(countResult[0].count / limit) },
  })
})

// PATCH /api/admin/users/:id/ban
route.patch('/users/:id/ban', async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const { sub } = c.get('jwtPayload')
  if (id === sub) return c.json({ error: 'cannot ban yourself' }, 400)

  const body = await c.req.json<{ banned: boolean }>()
  if (typeof body.banned !== 'boolean') return c.json({ error: 'banned (boolean) is required' }, 400)

  const db = c.get('db')
  const target = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, id)).limit(1)
  if (!target[0]) return c.json({ error: 'user not found' }, 404)
  if (target[0].role === 'superadmin') return c.json({ error: 'cannot ban a superadmin' }, 403)

  const result = await db
    .update(users)
    .set({ isBanned: body.banned })
    .where(eq(users.id, id))
    .returning({ id: users.id, username: users.username, isBanned: users.isBanned })
  return c.json({ user: result[0] })
})

// PATCH /api/admin/users/:id/role
route.patch('/users/:id/role', async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const { sub } = c.get('jwtPayload')
  if (id === sub) return c.json({ error: 'cannot change your own role' }, 400)

  const body = await c.req.json<{ role: 'user' | 'moderator' | 'superadmin' }>()
  if (!['user', 'moderator', 'superadmin'].includes(body.role)) {
    return c.json({ error: 'role must be user, moderator, or superadmin' }, 400)
  }

  const db = c.get('db')
  const result = await db
    .update(users)
    .set({ role: body.role })
    .where(eq(users.id, id))
    .returning({ id: users.id, username: users.username, role: users.role })
  if (!result[0]) return c.json({ error: 'user not found' }, 404)

  // If demoting from moderator, remove all category assignments
  if (body.role !== 'moderator') {
    await db.delete(categoryModerators).where(eq(categoryModerators.userId, id))
  }

  return c.json({ user: result[0] })
})

// GET /api/admin/moderators — list all moderator assignments
route.get('/moderators', async (c) => {
  const db = c.get('db')
  const rows = await db.run(rawSql`
    SELECT cm.id, cm.user_id, cm.category_id, cm.created_at,
           u.username, u.email,
           cat.name as category_name, cat.slug as category_slug
    FROM category_moderators cm
    JOIN users u ON u.id = cm.user_id
    JOIN categories cat ON cat.id = cm.category_id
    ORDER BY cat.name, u.username
  `)
  return c.json({ moderators: rows.results ?? [] })
})

// POST /api/admin/moderators — assign moderator to category
route.post('/moderators', async (c) => {
  const body = await c.req.json<{ userId: number; categoryId: number }>()
  if (!body.userId || !body.categoryId) return c.json({ error: 'userId and categoryId required' }, 400)

  const db = c.get('db')

  const user = await db.select({ role: users.role }).from(users).where(eq(users.id, body.userId)).limit(1)
  if (!user[0]) return c.json({ error: 'user not found' }, 404)
  if (user[0].role === 'superadmin') return c.json({ error: 'user is already a superadmin' }, 400)

  const cat = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, body.categoryId)).limit(1)
  if (!cat[0]) return c.json({ error: 'category not found' }, 404)

  // Auto-upgrade role to moderator if needed
  if (user[0].role === 'user') {
    await db.update(users).set({ role: 'moderator' }).where(eq(users.id, body.userId))
  }

  try {
    await db.insert(categoryModerators).values({ userId: body.userId, categoryId: body.categoryId })
  } catch {
    return c.json({ error: 'already assigned' }, 409)
  }

  return c.json({ success: true })
})

// DELETE /api/admin/moderators/:id — remove assignment
route.delete('/moderators/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const db = c.get('db')
  const row = await db.select({ userId: categoryModerators.userId }).from(categoryModerators).where(eq(categoryModerators.id, id)).limit(1)
  if (!row[0]) return c.json({ error: 'not found' }, 404)

  await db.delete(categoryModerators).where(eq(categoryModerators.id, id))

  // If user has no more category assignments, demote back to user
  const remaining = await db.select({ id: categoryModerators.id }).from(categoryModerators).where(eq(categoryModerators.userId, row[0].userId))
  if (remaining.length === 0) {
    await db.update(users).set({ role: 'user' }).where(eq(users.id, row[0].userId))
  }

  return c.json({ success: true })
})

// GET /api/admin/categories — list all with edit support
route.get('/categories', async (c) => {
  const db = c.get('db')
  const list = await db.select().from(categories).orderBy(categories.sortOrder, categories.id)
  return c.json({ categories: list })
})

// POST /api/admin/categories — create new category
route.post('/categories', async (c) => {
  const body = await c.req.json<{ name: string; slug: string; description?: string; sortOrder?: number }>()
  if (!body.name || !body.slug) return c.json({ error: 'name and slug are required' }, 400)
  if (body.name.length > 50) return c.json({ error: 'name must be under 50 characters' }, 400)
  if (!/^[a-z0-9-]+$/.test(body.slug)) return c.json({ error: 'slug must be lowercase alphanumeric with hyphens' }, 400)
  if (body.slug.length > 50) return c.json({ error: 'slug must be under 50 characters' }, 400)
  if (body.description && body.description.length > 500) return c.json({ error: 'description must be under 500 characters' }, 400)

  const db = c.get('db')
  try {
    const result = await db.insert(categories).values({
      name: body.name,
      slug: body.slug,
      description: body.description ?? null,
      sortOrder: body.sortOrder ?? 0,
    }).returning()
    return c.json({ category: result[0] }, 201)
  } catch (e) {
    console.error('create category error:', e)
    const msg = e instanceof Error ? e.message : String(e)
    if (msg.includes('UNIQUE')) return c.json({ error: 'slug already exists' }, 409)
    return c.json({ error: msg }, 500)
  }
})

// PATCH /api/admin/categories/:id — edit category
route.patch('/categories/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const body = await c.req.json<{ name?: string; description?: string; rules?: string; sortOrder?: number }>()
  const db = c.get('db')
  const updates: Record<string, unknown> = {}
  if (body.name !== undefined) {
    if (body.name.length > 50) return c.json({ error: 'name must be under 50 characters' }, 400)
    updates.name = body.name
  }
  if (body.description !== undefined) {
    if (body.description.length > 500) return c.json({ error: 'description must be under 500 characters' }, 400)
    updates.description = body.description
  }
  if (body.rules !== undefined) {
    if (body.rules.length > 5000) return c.json({ error: 'rules must be under 5000 characters' }, 400)
    updates.rules = body.rules
  }
  if (body.sortOrder !== undefined) updates.sortOrder = body.sortOrder

  const result = await db.update(categories).set(updates).where(eq(categories.id, id)).returning()
  if (!result[0]) return c.json({ error: 'category not found' }, 404)
  return c.json({ category: result[0] })
})

// DELETE /api/admin/categories/:id — delete category (only if empty)
route.delete('/categories/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const db = c.get('db')

  const threadCount = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(threads)
    .where(eq(threads.categoryId, id))

  if (threadCount[0].count > 0) {
    return c.json({ error: `该板块还有 ${threadCount[0].count} 个帖子，请先删除所有帖子再删除板块` }, 409)
  }

  // Remove moderator assignments first (FK), then delete
  await db.delete(categoryModerators).where(eq(categoryModerators.categoryId, id))
  const deleted = await db.delete(categories).where(eq(categories.id, id)).returning()
  if (!deleted[0]) return c.json({ error: 'category not found' }, 404)
  return c.json({ success: true })
})

export default route
