/** Share a URL via Web Share API when available, otherwise copy to clipboard. */
export async function shareUrl(url: string, title?: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, url })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
      // Fall through to clipboard if share fails for other reasons
    }
  }

  await navigator.clipboard.writeText(url)
  return 'copied'
}

export function threadShareUrl(threadId: number | string): string {
  return `${window.location.origin}/t/${threadId}`
}
