import { Hono } from 'hono'
import { sql } from 'drizzle-orm'
import type { AppContext } from '../index'

const route = new Hono<AppContext>()

route.get('/health', async (c) => {
  const db = c.get('db')

  let dbStatus = 'ok'
  let userCount = 0
  try {
    const result = await db.run(sql`SELECT COUNT(*) as count FROM users`)
    userCount = (result.rows?.[0] as { count: number } | undefined)?.count ?? 0
  } catch (e) {
    dbStatus = `error: ${String(e)}`
  }

  return c.json({
    status: 'ok',
    environment: c.env.ENVIRONMENT,
    database: dbStatus,
    userCount,
    timestamp: new Date().toISOString(),
  })
})

export default route
