import { createMiddleware } from 'hono/factory'
import { eq, and } from 'drizzle-orm'
import { verifyJwt, type JwtPayload } from '../services/auth'
import { categoryModerators } from '../db/schema'
import type { AppContext } from '../index'

export type AuthContext = AppContext & {
  Variables: AppContext['Variables'] & {
    jwtPayload: JwtPayload
  }
}

export const requireAuth = createMiddleware<AuthContext>(async (c, next) => {
  const authHeader = c.req.header('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return c.json({ error: 'Unauthorized' }, 401)
  }
  const token = authHeader.slice(7)
  try {
    const payload = await verifyJwt(token, c.env.JWT_SECRET)
    c.set('jwtPayload', payload)
    await next()
  } catch {
    return c.json({ error: 'Unauthorized' }, 401)
  }
})

export const requireAdmin = createMiddleware<AuthContext>(async (c, next) => {
  const authHeader = c.req.header('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return c.json({ error: 'Unauthorized' }, 401)
  }
  const token = authHeader.slice(7)
  try {
    const payload = await verifyJwt(token, c.env.JWT_SECRET)
    if (payload.role !== 'superadmin' && payload.role !== 'moderator') {
      return c.json({ error: 'Forbidden' }, 403)
    }
    c.set('jwtPayload', payload)
    await next()
  } catch {
    return c.json({ error: 'Unauthorized' }, 401)
  }
})

export const requireSuperAdmin = createMiddleware<AuthContext>(async (c, next) => {
  const authHeader = c.req.header('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return c.json({ error: 'Unauthorized' }, 401)
  }
  const token = authHeader.slice(7)
  try {
    const payload = await verifyJwt(token, c.env.JWT_SECRET)
    if (payload.role !== 'superadmin') {
      return c.json({ error: 'Forbidden' }, 403)
    }
    c.set('jwtPayload', payload)
    await next()
  } catch {
    return c.json({ error: 'Unauthorized' }, 401)
  }
})

// Check if a user is superadmin OR a moderator of a specific category
export async function isModerator(
  db: AppContext['Variables']['db'],
  userId: number,
  role: string,
  categoryId: number,
): Promise<boolean> {
  if (role === 'superadmin') return true
  if (role !== 'moderator') return false
  const row = await db
    .select({ id: categoryModerators.id })
    .from(categoryModerators)
    .where(and(eq(categoryModerators.userId, userId), eq(categoryModerators.categoryId, categoryId)))
    .limit(1)
  return row.length > 0
}
