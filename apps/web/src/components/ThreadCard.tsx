import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { timeAgo } from '../lib/time'
import { api } from '../lib/api'
import { shareUrl, threadShareUrl } from '../lib/share'
import { useAuth } from '../store/auth'
import { useToast } from '../store/toast'
import type { ThreadListItem } from '@my-forum/shared'

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

function firstImage(html: string): string | null {
  const m = html.match(/<img[^>]+src="([^"]+)"/)
  return m ? m[1] : null
}

type ThreadWithExtra = ThreadListItem & {
  firstPostContent?: string
  firstPostId?: number
  score?: number
  categoryName?: string
  categorySlug?: string
}

type ReactionState = { likes: number; dislikes: number; myReaction: 'like' | 'dislike' | null }

export function ThreadCard({ thread }: { thread: ThreadWithExtra }) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { show } = useToast()
  const preview = thread.firstPostContent ? stripHtml(thread.firstPostContent).slice(0, 300) : ''
  const img = thread.firstPostContent ? firstImage(thread.firstPostContent) : null

  const initScore = thread.score ?? 0
  const [score, setScore] = useState(initScore)
  const [myVote, setMyVote] = useState<'like' | 'dislike' | null>(null)

  const vote = useCallback(async (e: React.MouseEvent, type: 'like' | 'dislike') => {
    e.stopPropagation()
    if (!user || !thread.firstPostId) return
    try {
      const res = await api.post<ReactionState>('/reactions', { postId: thread.firstPostId, type })
      setScore(res.likes - res.dislikes)
      setMyVote(res.myReaction)
    } catch {}
  }, [user, thread.firstPostId])

  const catSlug = thread.categorySlug ?? (thread as any).categorySlug
  const catName = thread.categoryName ?? (thread as any).categoryName

  return (
    <div
      className={`post-card${thread.isPinned ? ' pinned' : ''}`}
      onClick={() => navigate(`/t/${thread.id}`)}
    >
      {/* Vote column */}
      <div className="post-card-vote" onClick={(e) => e.stopPropagation()}>
        <button
          className={`vote-btn up${myVote === 'like' ? ' active' : ''}`}
          onClick={(e) => vote(e, 'like')}
          title="点赞"
        >
          ▲
        </button>
        <span className={`vote-score${myVote === 'like' ? ' upvoted' : myVote === 'dislike' ? ' downvoted' : ''}`}>
          {score >= 1000 ? `${(score / 1000).toFixed(1)}k` : score}
        </span>
        <button
          className={`vote-btn down${myVote === 'dislike' ? ' active' : ''}`}
          onClick={(e) => vote(e, 'dislike')}
          title="踩"
        >
          ▼
        </button>
      </div>

      {/* Main content */}
      <div className="post-card-body">
        {/* Meta: #版块 · 用户名 · 时间 */}
        <div className="post-card-meta">
          {catSlug && (
            <>
              <span
                className="subreddit-link"
                onClick={(e) => { e.stopPropagation(); navigate(`/c/${catSlug}`) }}
              >
                #{catName ?? catSlug}
              </span>
              <span>·</span>
            </>
          )}
          <span>发布</span>
          <span
            className="user-link"
            onClick={(e) => { e.stopPropagation(); navigate(`/u/${thread.userId}`) }}
            style={{ cursor: 'pointer' }}
          >{thread.authorDisplayName || thread.authorUsername}</span>
          <span>·</span>
          <span>{timeAgo(thread.createdAt)}</span>
          {thread.isPinned && <span className="badge badge-pin">📌 置顶</span>}
          {thread.isLocked && <span className="badge badge-lock">🔒 锁定</span>}
        </div>

        {/* Title */}
        <div className="post-card-title">{thread.title}</div>

        {/* Preview */}
        {img ? (
          <div className="post-card-preview">
            <img
              src={img}
              alt="预览图"
              onClick={(e) => { e.stopPropagation(); navigate(`/t/${thread.id}`) }}
            />
            {preview && (
              <div style={{ marginTop: 6 }}>
                <p className="post-card-preview-text">{preview}</p>
              </div>
            )}
          </div>
        ) : preview ? (
          <div className="post-card-preview text-preview">
            <p className="post-card-preview-text">{preview}</p>
          </div>
        ) : null}

        {/* Action bar */}
        <div className="post-card-actions" onClick={(e) => e.stopPropagation()}>
          <button className="action-btn" onClick={() => navigate(`/t/${thread.id}`)}>
            💬 {thread.replyCount} 条评论
          </button>
          <button
            className="action-btn"
            onClick={async () => {
              try {
                const result = await shareUrl(threadShareUrl(thread.id), thread.title)
                if (result === 'copied') show('链接已复制', 'success')
              } catch {
                show('分享失败', 'error')
              }
            }}
          >
            ↗ 分享
          </button>
          <button className="action-btn" style={{ color: 'var(--text2)' }}>
            👁 {thread.viewCount}
          </button>
        </div>
      </div>
    </div>
  )
}
