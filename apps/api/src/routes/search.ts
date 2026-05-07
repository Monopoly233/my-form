import { Hono } from 'hono'
import { searchIndex } from '../services/search'
import type { AppContext } from '../index'

const route = new Hono<AppContext>()

// GET /api/search?q=&page=&limit=
route.get('/', async (c) => {
  const q = (c.req.query('q') ?? '').trim()
  if (!q || q.length < 2) {
    return c.json({ error: 'query must be at least 2 characters' }, 400)
  }

  const page = Math.max(1, Number(c.req.query('page') || 1))
  const limit = Math.min(50, Math.max(1, Number(c.req.query('limit') || 20)))
  const offset = (page - 1) * limit

  const db = c.get('db')

  try {
    const { results, total } = await searchIndex(db, q, { limit, offset })
    return c.json({
      query: q,
      results,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (e) {
    // FTS5 syntax errors from malformed queries
    return c.json({ error: 'invalid search query' }, 400)
  }
})

export default route
