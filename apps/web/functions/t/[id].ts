/**
 * Serve Open Graph / Twitter Card HTML to social crawlers for /t/:id.
 * Normal browsers get the SPA shell (index.html).
 */

interface Env {
  ASSETS: { fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> }
  API_BASE?: string
}

type PagesContext = {
  request: Request
  env: Env
  params: Record<string, string | string[]>
}

const SITE_NAME = '图登'
const DEFAULT_API_BASE = 'https://my-forum-api.lslsooke17.workers.dev/api'

const CRAWLER_RE =
  /facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|Discordbot|TelegramBot|WhatsApp|SkypeUriPreview|Applebot|redditbot|Embedly|Quora Link Preview|Pinterest|vkShare|W3C_Validator|Googlebot|bingbot|Baiduspider|DuckDuckBot|Slurp|ia_archiver|meta-externalagent|Iframely/i

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

function firstImageSrc(html: string): string | null {
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i)
  return m?.[1] ?? null
}

function absoluteUrl(maybeRelative: string, origin: string): string {
  try {
    return new URL(maybeRelative, origin).href
  } catch {
    return maybeRelative
  }
}

function isCrawler(ua: string): boolean {
  return CRAWLER_RE.test(ua)
}

function ogHtml(opts: {
  title: string
  description: string
  url: string
  image?: string | null
  siteOrigin: string
}): string {
  const title = escapeHtml(opts.title)
  const description = escapeHtml(opts.description)
  const url = escapeHtml(opts.url)
  const image = opts.image ? escapeHtml(opts.image) : ''
  const siteName = escapeHtml(SITE_NAME)
  const card = image ? 'summary_large_image' : 'summary'
  const favicon = escapeHtml(`${opts.siteOrigin}/favicon.svg`)

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <link rel="canonical" href="${url}" />
  <link rel="icon" type="image/svg+xml" href="${favicon}" />
  <meta property="og:site_name" content="${siteName}" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${url}" />
  ${image ? `<meta property="og:image" content="${image}" />` : ''}
  <meta name="twitter:card" content="${card}" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  ${image ? `<meta name="twitter:image" content="${image}" />` : ''}
</head>
<body>
  <h1>${title}</h1>
  <p>${description}</p>
  <p><a href="${url}">查看帖子</a></p>
</body>
</html>`
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const ua = context.request.headers.get('user-agent') ?? ''
  const url = new URL(context.request.url)
  const id = context.params.id

  // Humans → SPA
  if (!isCrawler(ua)) {
    return context.env.ASSETS.fetch(new URL('/index.html', url.origin))
  }

  const threadId = Number(Array.isArray(id) ? id[0] : id)
  if (!Number.isFinite(threadId)) {
    return new Response('Not Found', { status: 404 })
  }

  const apiBase = (context.env.API_BASE || DEFAULT_API_BASE).replace(/\/$/, '')
  const pageUrl = `${url.origin}/t/${threadId}`

  try {
    const res = await fetch(`${apiBase}/threads/${threadId}`, {
      headers: { Accept: 'application/json' },
    })

    if (!res.ok) {
      return new Response(
        ogHtml({
          title: `${SITE_NAME} · 帖子`,
          description: '帖子不存在或已删除',
          url: pageUrl,
          siteOrigin: url.origin,
        }),
        { status: res.status === 404 ? 404 : 502, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
      )
    }

    const data = (await res.json()) as {
      thread: {
        title: string
        categoryName?: string
        authorDisplayName?: string | null
        authorUsername?: string
        firstPostContent?: string
      }
    }

    const thread = data.thread
    const raw = thread.firstPostContent ?? ''
    const text = stripHtml(raw).slice(0, 200)
    const author = thread.authorDisplayName || thread.authorUsername || ''
    const cat = thread.categoryName ? `#${thread.categoryName}` : ''
    const description =
      text ||
      [cat, author ? `由 ${author} 发布` : ''].filter(Boolean).join(' · ') ||
      `${SITE_NAME} 上的讨论`

    const img = firstImageSrc(raw)
    const image = img ? absoluteUrl(img, url.origin) : null
    const title = `${thread.title} · ${SITE_NAME}`

    return new Response(
      ogHtml({
        title,
        description,
        url: pageUrl,
        image,
        siteOrigin: url.origin,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      },
    )
  } catch {
    return new Response(
      ogHtml({
        title: SITE_NAME,
        description: '暂时无法加载帖子预览',
        url: pageUrl,
        siteOrigin: url.origin,
      }),
      { status: 502, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    )
  }
}
