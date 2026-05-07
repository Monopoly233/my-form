import { Hono } from 'hono'
import { eq, and, desc, sql } from 'drizzle-orm'
import { notifications } from '../db/schema'
import { requireAuth, type AuthContext } from '../middleware/auth'

const route = new Hono<AuthContext>()

route.use('*', requireAuth)

// GET /api/notifications?page=&limit=&unreadOnly=
route.get('/', async (c) => {
  const { sub } = c.get('jwtPayload')
  const page = Math.max(1, Number(c.req.query('page') || 1))
  const limit = Math.min(50, Math.max(1, Number(c.req.query('limit') || 20)))
  const offset = (page - 1) * limit
  const unreadOnly = c.req.query('unreadOnly') === 'true'

  const db = c.get('db')

  const where = unreadOnly
    ? and(eq(notifications.userId, sub), eq(notifications.isRead, false))
    : eq(notifications.userId, sub)

  const [list, countResult, unreadCount] = await Promise.all([
    db
      .select()
      .from(notifications)
      .where(where)
      .orderBy(desc(notifications.createdAt))
      .limit(limit)
      .offset(offset),

    db.select({ count: sql<number>`COUNT(*)` }).from(notifications).where(where),

    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(notifications)
      .where(and(eq(notifications.userId, sub), eq(notifications.isRead, false))),
  ])

  return c.json({
    notifications: list,
    unreadCount: unreadCount[0].count,
    pagination: {
      page,
      limit,
      total: countResult[0].count,
      totalPages: Math.ceil(countResult[0].count / limit),
    },
  })
})

// PATCH /api/notifications/:id/read — mark single as read
route.patch('/:id/read', async (c) => {
  const { sub } = c.get('jwtPayload')
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const db = c.get('db')
  const result = await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, sub)))
    .returning({ id: notifications.id })

  if (!result[0]) return c.json({ error: 'notification not found' }, 404)
  return c.json({ success: true })
})

// PATCH /api/notifications/read-all — mark all as read
route.patch('/read-all', async (c) => {
  const { sub } = c.get('jwtPayload')
  const db = c.get('db')

  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.userId, sub), eq(notifications.isRead, false)))

  return c.json({ success: true })
})

// DELETE /api/notifications/:id
route.delete('/:id', async (c) => {
  const { sub } = c.get('jwtPayload')
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const db = c.get('db')
  const result = await db
    .delete(notifications)
    .where(and(eq(notifications.id, id), eq(notifications.userId, sub)))
    .returning({ id: notifications.id })

  if (!result[0]) return c.json({ error: 'notification not found' }, 404)
  return c.json({ success: true })
})

export default route
