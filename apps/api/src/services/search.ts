import type { DB } from '../db'
import { sql } from 'drizzle-orm'

// Index a thread (title + first post content)
export async function indexThread(
  db: DB,
  opts: { threadId: number; title: string; content: string; authorUsername: string; createdAt: string },
) {
  // Remove existing entry first
  await db.run(sql`DELETE FROM search_index WHERE type = 'thread' AND ref_id = ${opts.threadId}`)
  await db.run(sql`
    INSERT INTO search_index (content, title, type, ref_id, thread_id, author_username, created_at)
    VALUES (${opts.content}, ${opts.title}, 'thread', ${opts.threadId}, ${opts.threadId}, ${opts.authorUsername}, ${opts.createdAt})
  `)
}

// Index a reply post
export async function indexPost(
  db: DB,
  opts: { postId: number; threadId: number; content: string; authorUsername: string; createdAt: string },
) {
  await db.run(sql`DELETE FROM search_index WHERE type = 'post' AND ref_id = ${opts.postId}`)
  await db.run(sql`
    INSERT INTO search_index (content, title, type, ref_id, thread_id, author_username, created_at)
    VALUES (${opts.content}, '', 'post', ${opts.postId}, ${opts.threadId}, ${opts.authorUsername}, ${opts.createdAt})
  `)
}

// Remove from index
export async function removeFromIndex(db: DB, type: 'thread' | 'post', refId: number) {
  await db.run(sql`DELETE FROM search_index WHERE type = ${type} AND ref_id = ${refId}`)
}

// Search — returns ranked results via FTS5 BM25
export async function searchIndex(
  db: DB,
  query: string,
  opts: { limit?: number; offset?: number } = {},
) {
  const limit = opts.limit ?? 20
  const offset = opts.offset ?? 0

  // Sanitize: FTS5 query syntax needs quoting for safety
  const safeQuery = query.replace(/[^\w\s\u4e00-\u9fff]/g, ' ').trim()
  if (!safeQuery) return { results: [], total: 0 }

  // FTS5 prefix search: each word becomes word* (no quotes needed for simple alphanumeric)
  // Simple AND query: all words must appear
  const ftsQuery = safeQuery.split(/\s+/).filter(Boolean).join(' AND ')

  const [results, countResult] = await Promise.all([
    db.run(sql`
      SELECT type, ref_id, thread_id, title, author_username, created_at,
             snippet(search_index, 0, '<mark>', '</mark>', '...', 32) AS excerpt,
             rank
      FROM search_index
      WHERE search_index MATCH ${ftsQuery}
      ORDER BY rank
      LIMIT ${limit} OFFSET ${offset}
    `),
    db.run(sql`
      SELECT COUNT(*) as total FROM search_index WHERE search_index MATCH ${ftsQuery}
    `),
  ])

  const rows = (results.results ?? []) as {
    type: 'thread' | 'post'
    ref_id: number
    thread_id: number
    title: string
    author_username: string
    created_at: string
    excerpt: string
    rank: number
  }[]

  const countRows = (countResult.results ?? []) as { total: number }[]

  return {
    results: rows,
    total: countRows[0]?.total ?? 0,
  }
}
