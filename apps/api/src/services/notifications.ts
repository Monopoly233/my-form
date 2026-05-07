import { eq, inArray } from 'drizzle-orm'
import { users, notifications } from '../db/schema'
import type { DB } from '../db'

// Extract @username mentions from HTML content
export function extractMentions(content: string): string[] {
  const matches = content.match(/@([a-zA-Z0-9_]{3,20})/g) ?? []
  return [...new Set(matches.map((m) => m.slice(1)))]
}

export async function createNotification(
  db: DB,
  userId: number,
  type: 'reply' | 'like' | 'mention',
  content: string,
) {
  await db.insert(notifications).values({ userId, type, content })
}

// Called after a new post is created
export async function handlePostNotifications(
  db: DB,
  opts: {
    postId: number
    threadId: number
    authorId: number
    authorUsername: string
    content: string
    threadTitle: string
    threadAuthorId: number
    parentPostAuthorId?: number
  },
) {
  const tasks: Promise<unknown>[] = []

  // 1. Notify thread author on reply (not if replying to own thread)
  if (opts.threadAuthorId !== opts.authorId) {
    tasks.push(
      createNotification(
        db,
        opts.threadAuthorId,
        'reply',
        `@${opts.authorUsername} replied to your thread "${opts.threadTitle}"`,
      ),
    )
  }

  // 2. Notify parent post author (if nested reply, different from thread author)
  if (
    opts.parentPostAuthorId &&
    opts.parentPostAuthorId !== opts.authorId &&
    opts.parentPostAuthorId !== opts.threadAuthorId
  ) {
    tasks.push(
      createNotification(
        db,
        opts.parentPostAuthorId,
        'reply',
        `@${opts.authorUsername} replied to your post in "${opts.threadTitle}"`,
      ),
    )
  }

  // 3. Notify @mentioned users
  const mentionedUsernames = extractMentions(opts.content)
  if (mentionedUsernames.length > 0) {
    const mentionedUsers = await db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(inArray(users.username, mentionedUsernames))

    for (const u of mentionedUsers) {
      if (u.id !== opts.authorId) {
        tasks.push(
          createNotification(
            db,
            u.id,
            'mention',
            `@${opts.authorUsername} mentioned you in "${opts.threadTitle}"`,
          ),
        )
      }
    }
  }

  await Promise.all(tasks)
}
