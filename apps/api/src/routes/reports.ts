import { Hono } from 'hono'
import { eq, and } from 'drizzle-orm'
import { sql as rawSql } from 'drizzle-orm'
import { posts, threads } from '../db/schema'
import { requireAuth, requireAdmin, type AuthContext } from '../middleware/auth'

const route = new Hono<AuthContext>()

route.use('*', requireAuth)

// POST /api/reports
route.post('/', async (c) => {
  const { sub } = c.get('jwtPayload')
  const body = await c.req.json<{ targetType: 'post' | 'thread'; targetId: number; reason: string }>()

  if (!['post', 'thread'].includes(body.targetType) || !body.targetId || !body.reason?.trim()) {
    return c.json({ error: 'targetType (post|thread), targetId and reason are required' }, 400)
  }
  if (body.reason.length > 500) {
    return c.json({ error: 'reason must be under 500 characters' }, 400)
  }

  const db = c.get('db')

  if (body.targetType === 'post') {
    const p = await db.select({ id: posts.id }).from(posts)
      .where(and(eq(posts.id, body.targetId), eq(posts.isDeleted, false))).limit(1)
    if (!p[0]) return c.json({ error: 'post not found' }, 404)
  } else {
    const t = await db.select({ id: threads.id }).from(threads).where(eq(threads.id, body.targetId)).limit(1)
    if (!t[0]) return c.json({ error: 'thread not found' }, 404)
  }

  // Prevent duplicate pending report
  const existing = await db.run(rawSql`
    SELECT id FROM reports
    WHERE reporter_id = ${sub} AND target_type = ${body.targetType}
      AND target_id = ${body.targetId} AND status = 'pending'
    LIMIT 1
  `)
  if ((existing.results ?? []).length > 0) {
    return c.json({ error: 'you already have a pending report for this content' }, 409)
  }

  await db.run(rawSql`
    INSERT INTO reports (reporter_id, target_type, target_id, reason)
    VALUES (${sub}, ${body.targetType}, ${body.targetId}, ${body.reason.trim()})
  `)

  return c.json({ success: true, message: 'report submitted' }, 201)
})

// GET /api/reports — admin only
route.get('/', requireAdmin, async (c) => {
  const page = Math.max(1, Number(c.req.query('page') || 1))
  const limit = Math.min(50, Math.max(1, Number(c.req.query('limit') || 20)))
  const offset = (page - 1) * limit
  const status = c.req.query('status') || 'pending'

  const db = c.get('db')

  const [list, countResult] = await Promise.all([
    db.run(rawSql`
      SELECT r.id, r.target_type, r.target_id, r.reason, r.status,
             r.created_at, r.resolved_at,
             u.username AS reporter_username,
             ru.username AS resolved_by_username
      FROM reports r
      LEFT JOIN users u ON u.id = r.reporter_id
      LEFT JOIN users ru ON ru.id = r.resolved_by
      WHERE r.status = ${status}
      ORDER BY r.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `),
    db.run(rawSql`SELECT COUNT(*) as total FROM reports WHERE status = ${status}`),
  ])

  const total = ((countResult.results ?? [])[0] as { total: number } | undefined)?.total ?? 0

  return c.json({
    reports: list.results ?? [],
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  })
})

// PATCH /api/reports/:id — resolve or dismiss
route.patch('/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const { sub } = c.get('jwtPayload')
  const body = await c.req.json<{ status: 'resolved' | 'dismissed' }>()

  if (!['resolved', 'dismissed'].includes(body.status)) {
    return c.json({ error: 'status must be resolved or dismissed' }, 400)
  }

  const db = c.get('db')
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19)

  const result = await db.run(rawSql`
    UPDATE reports SET status = ${body.status}, resolved_by = ${sub}, resolved_at = ${now}
    WHERE id = ${id} AND status = 'pending'
  `)

  if ((result.meta?.changes ?? 0) === 0) {
    return c.json({ error: 'report not found or already resolved' }, 404)
  }

  return c.json({ success: true })
})

export default route
