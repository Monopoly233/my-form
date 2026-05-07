import { Hono } from 'hono'
import { eq, and, sql } from 'drizzle-orm'
import { reactions, posts, threads, users } from '../db/schema'
import { requireAuth, type AuthContext } from '../middleware/auth'
import { createNotification } from '../services/notifications'

const route = new Hono<AuthContext>()

route.use('*', requireAuth)

// POST /api/reactions  { postId, type: 'like'|'dislike' }
// Toggle: same type again = remove, different type = switch
route.post('/', async (c) => {
  const { sub } = c.get('jwtPayload')
  const body = await c.req.json<{ postId: number; type: 'like' | 'dislike' }>()

  if (!body.postId || !['like', 'dislike'].includes(body.type)) {
    return c.json({ error: 'postId and type (like|dislike) are required' }, 400)
  }

  const db = c.get('db')

  // Verify post exists
  const post = await db
    .select({ id: posts.id, userId: posts.userId, threadId: posts.threadId, isDeleted: posts.isDeleted })
    .from(posts)
    .where(eq(posts.id, body.postId))
    .limit(1)

  if (!post[0] || post[0].isDeleted) return c.json({ error: 'post not found' }, 404)

  const existing = await db
    .select()
    .from(reactions)
    .where(and(eq(reactions.userId, sub), eq(reactions.postId, body.postId)))
    .limit(1)

  let action: 'added' | 'removed' | 'switched'

  if (existing[0]) {
    if (existing[0].type === body.type) {
      // Same type → toggle off
      await db.delete(reactions).where(eq(reactions.id, existing[0].id))
      action = 'removed'
    } else {
      // Different type → switch
      await db.update(reactions).set({ type: body.type }).where(eq(reactions.id, existing[0].id))
      action = 'switched'
    }
  } else {
    // New reaction
    await db.insert(reactions).values({ userId: sub, postId: body.postId, type: body.type })
    action = 'added'

    // Notify post author on like (not self-like)
    if (body.type === 'like' && post[0].userId !== sub) {
      const reactor = await db.select({ username: users.username }).from(users).where(eq(users.id, sub)).limit(1)
      if (reactor[0]) {
        await createNotification(db, post[0].userId, 'like', `@${reactor[0].username} liked your post`)
      }
    }
  }

  // Return current counts
  const counts = await db
    .select({
      type: reactions.type,
      count: sql<number>`COUNT(*)`,
    })
    .from(reactions)
    .where(eq(reactions.postId, body.postId))
    .groupBy(reactions.type)

  const likes = counts.find((r) => r.type === 'like')?.count ?? 0
  const dislikes = counts.find((r) => r.type === 'dislike')?.count ?? 0

  const myReaction = action === 'removed' ? null : body.type

  return c.json({ action, postId: body.postId, likes, dislikes, myReaction })
})

// GET /api/reactions?postId=  — counts + current user's reaction
route.get('/', async (c) => {
  const postId = Number(c.req.query('postId'))
  if (!postId) return c.json({ error: 'postId is required' }, 400)

  const { sub } = c.get('jwtPayload')
  const db = c.get('db')

  const [counts, myReaction] = await Promise.all([
    db
      .select({ type: reactions.type, count: sql<number>`COUNT(*)` })
      .from(reactions)
      .where(eq(reactions.postId, postId))
      .groupBy(reactions.type),

    db
      .select({ type: reactions.type })
      .from(reactions)
      .where(and(eq(reactions.postId, postId), eq(reactions.userId, sub)))
      .limit(1),
  ])

  return c.json({
    postId,
    likes: counts.find((r) => r.type === 'like')?.count ?? 0,
    dislikes: counts.find((r) => r.type === 'dislike')?.count ?? 0,
    myReaction: myReaction[0]?.type ?? null,
  })
})

export default route
