import { Hono } from 'hono'
import { eq, asc, sql, and } from 'drizzle-orm'
import { posts, threads, users } from '../db/schema'
import { requireAuth, isModerator, type AuthContext } from '../middleware/auth'
import { handlePostNotifications } from '../services/notifications'
import { indexPost, removeFromIndex } from '../services/search'
import type { AppContext } from '../index'

const route = new Hono<AppContext>()

// GET /api/posts?threadId=&page=&limit=  — public, paginated
route.get('/', async (c) => {
  const threadId = Number(c.req.query('threadId'))
  if (!threadId) return c.json({ error: 'threadId is required' }, 400)

  const page = Math.max(1, Number(c.req.query('page') || 1))
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') || 20)))
  const offset = (page - 1) * limit

  const db = c.get('db')

  const [list, countResult] = await Promise.all([
    db
      .select({
        id: posts.id,
        threadId: posts.threadId,
        userId: posts.userId,
        content: posts.content,
        parentPostId: posts.parentPostId,
        isDeleted: posts.isDeleted,
        createdAt: posts.createdAt,
        updatedAt: posts.updatedAt,
        authorUsername: users.username,
        authorDisplayName: users.displayName,
        authorAvatarUrl: users.avatarUrl,
        authorRole: users.role,
      })
      .from(posts)
      .leftJoin(users, eq(posts.userId, users.id))
      .where(and(eq(posts.threadId, threadId), eq(posts.isDeleted, false)))
      .orderBy(asc(posts.createdAt))
      .limit(limit)
      .offset(offset),

    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(posts)
      .where(and(eq(posts.threadId, threadId), eq(posts.isDeleted, false))),
  ])

  return c.json({
    posts: list,
    pagination: {
      page,
      limit,
      total: countResult[0].count,
      totalPages: Math.ceil(countResult[0].count / limit),
    },
  })
})

// POST /api/posts — requires auth
const authRoute = new Hono<AuthContext>()

authRoute.post('/', requireAuth, async (c) => {
  const { sub } = c.get('jwtPayload')
  const body = await c.req.json<{ threadId: number; content: string; parentPostId?: number }>()

  if (!body.threadId || !body.content?.trim()) {
    return c.json({ error: 'threadId and content are required' }, 400)
  }
  if (body.content.length > 50000) {
    return c.json({ error: 'content must be under 50000 characters' }, 400)
  }

  const db = c.get('db')

  // Check thread exists and is not locked
  const thread = await db
    .select({ id: threads.id, isLocked: threads.isLocked, userId: threads.userId, title: threads.title })
    .from(threads)
    .where(eq(threads.id, body.threadId))
    .limit(1)

  if (!thread[0]) return c.json({ error: 'thread not found' }, 404)
  if (thread[0].isLocked) return c.json({ error: 'thread is locked' }, 403)

  // Validate parent post and get its author
  let parentPostAuthorId: number | undefined
  if (body.parentPostId) {
    const parent = await db
      .select({ id: posts.id, userId: posts.userId })
      .from(posts)
      .where(and(eq(posts.id, body.parentPostId), eq(posts.threadId, body.threadId)))
      .limit(1)
    if (!parent[0]) return c.json({ error: 'parent post not found in this thread' }, 404)
    parentPostAuthorId = parent[0].userId
  }

  // Get author username
  const author = await db
    .select({ username: users.username })
    .from(users)
    .where(eq(users.id, sub))
    .limit(1)

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19)

  const result = await db
    .insert(posts)
    .values({
      threadId: body.threadId,
      userId: sub,
      content: body.content.trim(),
      parentPostId: body.parentPostId ?? null,
    })
    .returning()

  const newPost = result[0]

  // Update thread's updatedAt + fire notifications + index (non-blocking)
  await Promise.all([
    db.update(threads).set({ updatedAt: now }).where(eq(threads.id, body.threadId)),
    handlePostNotifications(db, {
      postId: newPost.id,
      threadId: body.threadId,
      authorId: sub,
      authorUsername: author[0]?.username ?? 'unknown',
      content: body.content,
      threadTitle: thread[0].title,
      threadAuthorId: thread[0].userId,
      parentPostAuthorId,
    }),
  ])
  indexPost(db, {
    postId: newPost.id,
    threadId: body.threadId,
    content: body.content,
    authorUsername: author[0]?.username ?? '',
    createdAt: newPost.createdAt,
  }).catch(() => {})

  return c.json({ post: newPost }, 201)
})

// PATCH /api/posts/:id — edit own post
authRoute.patch('/:id', requireAuth, async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const { sub, role } = c.get('jwtPayload')
  const body = await c.req.json<{ content: string }>()

  if (!body.content?.trim()) return c.json({ error: 'content is required' }, 400)

  const db = c.get('db')
  const existing = await db
    .select({ userId: posts.userId, isDeleted: posts.isDeleted, threadId: posts.threadId })
    .from(posts)
    .where(eq(posts.id, id))
    .limit(1)

  if (!existing[0] || existing[0].isDeleted) return c.json({ error: 'post not found' }, 404)

  const thread = await db.select({ categoryId: threads.categoryId, isLocked: threads.isLocked }).from(threads).where(eq(threads.id, existing[0].threadId)).limit(1)
  const canMod = await isModerator(db, sub, role, thread[0]?.categoryId ?? 0)
  if (existing[0].userId !== sub && !canMod) return c.json({ error: 'Forbidden' }, 403)

  // Check thread is not locked (mods bypass)
  if (!canMod) {
    if (thread[0]?.isLocked) return c.json({ error: 'thread is locked' }, 403)
  }

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
  const result = await db
    .update(posts)
    .set({ content: body.content.trim(), updatedAt: now })
    .where(eq(posts.id, id))
    .returning()

  return c.json({ post: result[0] })
})

// DELETE /api/posts/:id — soft delete (own post or admin)
authRoute.delete('/:id', requireAuth, async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const { sub, role } = c.get('jwtPayload')
  const db = c.get('db')

  const existing = await db
    .select({ userId: posts.userId, isDeleted: posts.isDeleted, threadId: posts.threadId })
    .from(posts)
    .where(eq(posts.id, id))
    .limit(1)

  if (!existing[0] || existing[0].isDeleted) return c.json({ error: 'post not found' }, 404)
  const delThread = await db.select({ categoryId: threads.categoryId }).from(threads).where(eq(threads.id, existing[0].threadId)).limit(1)
  const canModDel = await isModerator(db, sub, role, delThread[0]?.categoryId ?? 0)
  if (existing[0].userId !== sub && !canModDel) return c.json({ error: 'Forbidden' }, 403)

  await Promise.all([
    db.update(posts).set({ isDeleted: true }).where(eq(posts.id, id)),
    removeFromIndex(db, 'post', id),
  ])
  return c.json({ success: true })
})

route.route('/', authRoute)
export default route
