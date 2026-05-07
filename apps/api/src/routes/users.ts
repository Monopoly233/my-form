import { Hono } from 'hono'
import { eq, desc, sql } from 'drizzle-orm'
import { users, threads, posts, categories, reactions } from '../db/schema'
import { hashPassword, verifyPassword } from '../services/auth'
import { requireAuth, type AuthContext } from '../middleware/auth'

const route = new Hono<AuthContext>()

// All user routes require auth
route.use('*', requireAuth)

// GET /api/users/:id  — public profile
route.get('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const db = c.get('db')
  const result = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1)

  if (!result[0]) return c.json({ error: 'user not found' }, 404)
  return c.json({ user: result[0] })
})

// GET /api/users/:id/threads — public, all threads by user, newest first
route.get('/:id/threads', async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)
  const page = Math.max(1, Number(c.req.query('page') || 1))
  const limit = Math.min(50, Math.max(1, Number(c.req.query('limit') || 20)))
  const offset = (page - 1) * limit

  const db = c.get('db')
  const [list, countResult] = await Promise.all([
    db
      .select({
        id: threads.id,
        title: threads.title,
        categoryId: threads.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        userId: threads.userId,
        viewCount: threads.viewCount,
        isPinned: threads.isPinned,
        isLocked: threads.isLocked,
        createdAt: threads.createdAt,
        updatedAt: threads.updatedAt,
        authorUsername: users.username,
        authorDisplayName: users.displayName,
        authorAvatarUrl: users.avatarUrl,
        replyCount: sql<number>`MAX(0, (SELECT COUNT(*) - 1 FROM ${posts} WHERE ${posts.threadId} = ${threads.id} AND ${posts.isDeleted} = 0))`,
        firstPostContent: sql<string>`(SELECT content FROM ${posts} WHERE ${posts.threadId} = ${threads.id} AND ${posts.isDeleted} = 0 ORDER BY ${posts.id} ASC LIMIT 1)`,
        firstPostId: sql<number>`(SELECT id FROM ${posts} WHERE ${posts.threadId} = ${threads.id} AND ${posts.isDeleted} = 0 ORDER BY ${posts.id} ASC LIMIT 1)`,
        score: sql<number>`(SELECT COALESCE(SUM(CASE WHEN type='like' THEN 1 WHEN type='dislike' THEN -1 ELSE 0 END),0) FROM ${reactions} WHERE post_id=(SELECT id FROM ${posts} WHERE ${posts.threadId}=${threads.id} AND ${posts.isDeleted}=0 ORDER BY ${posts.id} ASC LIMIT 1))`,
      })
      .from(threads)
      .leftJoin(categories, eq(threads.categoryId, categories.id))
      .leftJoin(users, eq(threads.userId, users.id))
      .where(eq(threads.userId, id))
      .orderBy(desc(threads.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`COUNT(*)` }).from(threads).where(eq(threads.userId, id)),
  ])

  return c.json({
    threads: list,
    pagination: { page, limit, total: countResult[0].count, totalPages: Math.ceil(countResult[0].count / limit) },
  })
})

// PATCH /api/users/me — update profile
route.patch('/me', async (c) => {
  const { sub } = c.get('jwtPayload')
  const body = await c.req.json<{ username?: string; displayName?: string; currentPassword?: string; newPassword?: string }>()
  const db = c.get('db')

  const updates: Partial<typeof users.$inferInsert> = {}

  if (body.displayName !== undefined) {
    const dn = body.displayName.trim()
    if (dn.length > 20) {
      return c.json({ error: 'displayName must be 20 characters or fewer' }, 400)
    }
    updates.displayName = dn || null
  }

  if (body.username !== undefined) {
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(body.username)) {
      return c.json({ error: 'invalid username format' }, 400)
    }
    const taken = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, body.username))
      .limit(1)
    if (taken.length > 0 && taken[0].id !== sub) {
      return c.json({ error: 'username already taken' }, 409)
    }
    updates.username = body.username
  }

  if (body.newPassword !== undefined) {
    if (!body.currentPassword) {
      return c.json({ error: 'currentPassword is required to change password' }, 400)
    }
    if (body.newPassword.length < 8) {
      return c.json({ error: 'newPassword must be at least 8 characters' }, 400)
    }
    const current = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, sub)).limit(1)
    if (!current[0]) return c.json({ error: 'user not found' }, 404)
    const ok = await verifyPassword(body.currentPassword, current[0].passwordHash)
    if (!ok) return c.json({ error: 'incorrect current password' }, 401)
    updates.passwordHash = await hashPassword(body.newPassword)
  }

  if (Object.keys(updates).length === 0) {
    return c.json({ error: 'nothing to update' }, 400)
  }

  const result = await db
    .update(users)
    .set(updates)
    .where(eq(users.id, sub))
    .returning({
      id: users.id,
      email: users.email,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      role: users.role,
      createdAt: users.createdAt,
    })

  return c.json({ user: result[0] })
})

// POST /api/users/me/avatar — upload avatar to R2
route.post('/me/avatar', async (c) => {
  const { sub } = c.get('jwtPayload')

  const formData = await c.req.formData()
  const file = formData.get('avatar')

  if (!file || typeof file === 'string') {
    return c.json({ error: 'avatar file is required' }, 400)
  }

  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  if (!allowed.includes(file.type)) {
    return c.json({ error: 'only jpeg, png, webp, gif are allowed' }, 400)
  }
  if (file.size > 2 * 1024 * 1024) {
    return c.json({ error: 'avatar must be under 2MB' }, 400)
  }

  const extMap: Record<string, string> = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  }
  const ext = extMap[file.type] ?? 'jpg'
  // Add timestamp so browsers don't serve stale cached avatars
  const key = `avatars/${sub}-${Date.now()}.${ext}`

  await c.env.BUCKET.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type },
  })

  const avatarUrl = `/api/r2/${key}`

  const db = c.get('db')
  const result = await db
    .update(users)
    .set({ avatarUrl })
    .where(eq(users.id, sub))
    .returning({
      id: users.id,
      email: users.email,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      role: users.role,
      createdAt: users.createdAt,
    })

  return c.json({ user: result[0] })
})

export default route
