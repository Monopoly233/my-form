import { Hono } from 'hono'
import { requireAuth, type AuthContext } from '../middleware/auth'

const route = new Hono<AuthContext>()

route.use('*', requireAuth)

// POST /api/upload/image — upload any image, return public URL
route.post('/image', async (c) => {
  const { sub } = c.get('jwtPayload')

  const formData = await c.req.formData()
  const file = formData.get('image')

  if (!file || typeof file === 'string') {
    return c.json({ error: '需要上传图片文件' }, 400)
  }

  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  if (!allowed.includes(file.type)) {
    return c.json({ error: '仅支持 JPEG、PNG、WebP、GIF 格式' }, 400)
  }
  if (file.size > 8 * 1024 * 1024) {
    return c.json({ error: '图片大小不能超过 8MB' }, 400)
  }

  const ext = file.type.split('/')[1].replace('jpeg', 'jpg')
  const key = `images/${sub}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`

  await c.env.BUCKET.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type },
  })

  // URL 指向我们的 R2 代理接口
  const url = `/api/r2/${key}`

  return c.json({ url })
})

export default route
