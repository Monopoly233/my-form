type PageMeta = {
  title?: string
  description?: string
  image?: string | null
  url?: string
  type?: 'website' | 'article'
}

const SITE_NAME = '图登'
const DEFAULT_DESCRIPTION = '欢迎来到图登论坛，分享你的想法、问题和内容。'

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = content
}

function upsertLink(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    document.head.appendChild(el)
  }
  el.href = href
}

/** Update document title + Open Graph / Twitter meta tags (client-side). */
export function setPageMeta({
  title,
  description = DEFAULT_DESCRIPTION,
  image,
  url = window.location.href,
  type = 'website',
}: PageMeta) {
  const fullTitle = title ? `${title} · ${SITE_NAME}` : SITE_NAME
  document.title = fullTitle

  upsertMeta('name', 'description', description)
  upsertMeta('property', 'og:site_name', SITE_NAME)
  upsertMeta('property', 'og:type', type)
  upsertMeta('property', 'og:title', fullTitle)
  upsertMeta('property', 'og:description', description)
  upsertMeta('property', 'og:url', url)
  upsertMeta('name', 'twitter:card', image ? 'summary_large_image' : 'summary')
  upsertMeta('name', 'twitter:title', fullTitle)
  upsertMeta('name', 'twitter:description', description)
  upsertLink('canonical', url)

  if (image) {
    upsertMeta('property', 'og:image', image)
    upsertMeta('name', 'twitter:image', image)
  }
}

export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

export function firstImageSrc(html: string): string | null {
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i)
  return m?.[1] ?? null
}

export function absoluteUrl(maybeRelative: string, origin = window.location.origin): string {
  try {
    return new URL(maybeRelative, origin).href
  } catch {
    return maybeRelative
  }
}
