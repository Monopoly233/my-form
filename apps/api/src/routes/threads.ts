import { Hono } from 'hono'
import { eq, desc, sql } from 'drizzle-orm'
import { threads, posts, users, categories, reactions } from '../db/schema'
import { requireAuth, requireAdmin, isModerator, type AuthContext } from '../middleware/auth'
import { indexThread, removeFromIndex } from '../services/search'
import type { AppContext } from '../index'

const route = new Hono<AppContext>()

// GET /api/threads?categoryId=&page=&limit=  — public, paginated
route.get('/', async (c) => {
  const categoryId = Number(c.req.query('categoryId'))
  const page = Math.max(1, Number(c.req.query('page') || 1))
  const limit = Math.min(50, Math.max(1, Number(c.req.query('limit') || 20)))
  const offset = (page - 1) * limit
  const sort = c.req.query('sort') || 'hot' // hot | new | top

  const db = c.get('db')

  const where = categoryId ? eq(threads.categoryId, categoryId) : undefined

  // Score subquery (likes - dislikes on first post)
  const scoreSql = sql<number>`(SELECT COALESCE(SUM(CASE WHEN ${reactions.type}='like' THEN 1 WHEN ${reactions.type}='dislike' THEN -1 ELSE 0 END),0) FROM ${reactions} WHERE ${reactions.postId}=(SELECT id FROM ${posts} WHERE ${posts.threadId}=${threads.id} AND ${posts.isDeleted}=0 ORDER BY ${posts.id} ASC LIMIT 1))`

  // Hot score: score / (age_hours + 2)  — penalises old posts
  const hotSql = sql<number>`(${scoreSql} * 1.0 / ((CAST((julianday('now') - julianday(${threads.createdAt})) * 24 AS INTEGER) + 2)))`

  const orderBy =
    sort === 'new'
      ? [desc(threads.isPinned), desc(threads.createdAt)]
      : sort === 'top'
      ? [desc(threads.isPinned), desc(scoreSql)]
      : [desc(threads.isPinned), desc(hotSql)]  // hot (default)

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
        score: scoreSql,
      })
      .from(threads)
      .leftJoin(users, eq(threads.userId, users.id))
      .leftJoin(categories, eq(threads.categoryId, categories.id))
      .where(where)
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset),

    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(threads)
      .where(where),
  ])

  return c.json({
    threads: list,
    pagination: {
      page,
      limit,
      total: countResult[0].count,
      totalPages: Math.ceil(countResult[0].count / limit),
    },
  })
})

// GET /api/threads/:id — public, increments view count
route.get('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const db = c.get('db')

  const result = await db
    .select({
      id: threads.id,
      title: threads.title,
      categoryId: threads.categoryId,
      userId: threads.userId,
      viewCount: threads.viewCount,
      isPinned: threads.isPinned,
      isLocked: threads.isLocked,
      createdAt: threads.createdAt,
      updatedAt: threads.updatedAt,
      authorUsername: users.username,
      authorDisplayName: users.displayName,
      authorAvatarUrl: users.avatarUrl,
      categoryName: categories.name,
      categorySlug: categories.slug,
      replyCount: sql<number>`MAX(0, (SELECT COUNT(*) - 1 FROM ${posts} WHERE ${posts.threadId} = ${threads.id} AND ${posts.isDeleted} = 0))`,
      firstPostContent: sql<string>`(SELECT content FROM ${posts} WHERE ${posts.threadId} = ${threads.id} AND ${posts.isDeleted} = 0 ORDER BY ${posts.id} ASC LIMIT 1)`,
    })
    .from(threads)
    .leftJoin(users, eq(threads.userId, users.id))
    .leftJoin(categories, eq(threads.categoryId, categories.id))
    .where(eq(threads.id, id))
    .limit(1)

  if (!result[0]) return c.json({ error: 'thread not found' }, 404)

  // Increment view count (fire and forget)
  c.executionCtx?.waitUntil(
    db.update(threads).set({ viewCount: sql`${threads.viewCount} + 1` }).where(eq(threads.id, id)),
  )

  return c.json({ thread: result[0] })
})

// POST /api/threads — requires auth
const authRoute = new Hono<AuthContext>()

authRoute.post('/', requireAuth, async (c) => {
  const { sub } = c.get('jwtPayload')
  const body = await c.req.json<{ categoryId: number; title: string; content: string }>()

  if (!body.categoryId || !body.title?.trim() || !body.content?.trim()) {
    return c.json({ error: 'categoryId, title and content are required' }, 400)
  }
  if (body.title.length > 200) {
    return c.json({ error: 'title must be under 200 characters' }, 400)
  }
  if (body.content.length > 50000) {
    return c.json({ error: 'content must be under 50000 characters' }, 400)
  }

  const db = c.get('db')

  // Verify category exists
  const cat = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, body.categoryId)).limit(1)
  if (!cat[0]) return c.json({ error: 'category not found' }, 404)

  // Create thread + first post in one go
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19)

  const threadResult = await db
    .insert(threads)
    .values({
      categoryId: body.categoryId,
      userId: sub,
      title: body.title.trim(),
      updatedAt: now,
    })
    .returning()

  const thread = threadResult[0]

  const author = await db.select({ username: users.username }).from(users).where(eq(users.id, sub)).limit(1)

  await db.insert(posts).values({ threadId: thread.id, userId: sub, content: body.content })
  indexThread(db, {
    threadId: thread.id,
    title: thread.title,
    content: body.content,
    authorUsername: author[0]?.username ?? '',
    createdAt: thread.createdAt,
  }).catch(() => {})

  return c.json({ thread }, 201)
})

// Admin: pin / lock / delete thread
authRoute.patch('/:id', requireAuth, async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const { sub, role } = c.get('jwtPayload')
  const body = await c.req.json<{ isPinned?: boolean; isLocked?: boolean }>()

  const db = c.get('db')
  const existing = await db.select().from(threads).where(eq(threads.id, id)).limit(1)
  if (!existing[0]) return c.json({ error: 'thread not found' }, 404)

  // Only superadmin or category moderator can pin/lock
  if (body.isPinned !== undefined || body.isLocked !== undefined) {
    const canMod = await isModerator(db, sub, role, existing[0].categoryId)
    if (!canMod) return c.json({ error: 'Forbidden' }, 403)
  }

  const updates: Partial<typeof threads.$inferInsert> = {}
  if (body.isPinned !== undefined) updates.isPinned = body.isPinned
  if (body.isLocked !== undefined) updates.isLocked = body.isLocked

  if (Object.keys(updates).length === 0) return c.json({ error: 'nothing to update' }, 400)

  const result = await db.update(threads).set(updates).where(eq(threads.id, id)).returning()
  return c.json({ thread: result[0] })
})

authRoute.delete('/:id', requireAuth, async (c) => {
  const id = Number(c.req.param('id'))
  if (isNaN(id)) return c.json({ error: 'invalid id' }, 400)

  const { sub, role } = c.get('jwtPayload')
  const db = c.get('db')

  try {
    const existing = await db.select({ userId: threads.userId, categoryId: threads.categoryId }).from(threads).where(eq(threads.id, id)).limit(1)
    if (!existing[0]) return c.json({ error: 'thread not found' }, 404)
    const canDelete = existing[0].userId === sub || await isModerator(db, sub, role, existing[0].categoryId)
    if (!canDelete) return c.json({ error: 'Forbidden' }, 403)

    // Delete in FK dependency order: reactions → posts → thread
    const threadPosts = await db.select({ id: posts.id }).from(posts).where(eq(posts.threadId, id))
    const postIds = threadPosts.map((p) => p.id)
    for (const postId of postIds) {
      await db.delete(reactions).where(eq(reactions.postId, postId))
    }
    await db.delete(posts).where(eq(posts.threadId, id))
    await db.delete(threads).where(eq(threads.id, id))

    // Non-fatal: remove from search index
    removeFromIndex(db, 'thread', id).catch(() => {})

    return c.json({ success: true })
  } catch (e) {
    console.error('delete thread error:', e)
    return c.json({ error: 'internal error' }, 500)
  }
})

route.route('/', authRoute)
export default route
