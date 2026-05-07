import { Hono } from 'hono'
import type { AppContext } from '../index'

const route = new Hono<AppContext>()

// GET /api/r2/* — serve objects from R2 bucket
route.get('/*', async (c) => {
  // Extract the key after /api/r2/
  const url = new URL(c.req.url)
  const key = url.pathname.replace(/^\/api\/r2\//, '')

  if (!key) return c.json({ error: 'Not found' }, 404)

  const obj = await c.env.BUCKET.get(key)
  if (!obj) return c.json({ error: 'Not found' }, 404)

  const contentType = obj.httpMetadata?.contentType ?? 'application/octet-stream'
  const body = await obj.arrayBuffer()

  return new Response(body, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
})

export default route
