import { useEffect, useState, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { shareUrl, threadShareUrl } from '../lib/share'
import { setPageMeta, stripHtml, firstImageSrc, absoluteUrl } from '../lib/meta'
import { timeAgo } from '../lib/time'
import { Avatar } from '../components/Avatar'
import { Editor } from '../components/Editor'
import { Lightbox } from '../components/Lightbox'
import { Pagination } from '../components/Pagination'
import { useAuth } from '../store/auth'
import { useToast } from '../store/toast'
import type { ThreadDetail, PostWithAuthor, Pagination as PaginationType } from '@my-forum/shared'

type ReactionState = { likes: number; dislikes: number; myReaction: 'like' | 'dislike' | null }

/* ===== Vote column ===== */
function VoteColumn({ score, myVote, onVote, size = 'md' }: {
  score: number
  myVote: 'like' | 'dislike' | null
  onVote: (type: 'like' | 'dislike') => void
  size?: 'sm' | 'md'
}) {
  const cls = size === 'sm' ? 'comment-vote' : 'post-detail-vote'
  return (
    <div className={cls}>
      <button className={`vote-btn up${myVote === 'like' ? ' active' : ''}`} onClick={() => onVote('like')} title="点赞">▲</button>
      <span className={`vote-score${myVote === 'like' ? ' upvoted' : myVote === 'dislike' ? ' downvoted' : ''}`}>
        {score >= 1000 ? `${(score / 1000).toFixed(1)}k` : score}
      </span>
      <button className={`vote-btn down${myVote === 'dislike' ? ' active' : ''}`} onClick={() => onVote('dislike')} title="踩">▼</button>
    </div>
  )
}

/* ===== Inline reply box ===== */
function InlineReplyBox({ replyTo, onSubmit, onCancel }: {
  replyTo: PostWithAuthor
  onSubmit: (content: string, parentId: number) => Promise<void>
  onCancel: () => void
}) {
  const [content, setContent] = useState('')
  const [editorKey] = useState(() => Math.random())
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!content || content === '<p></p>') return
    setSubmitting(true)
    try {
      await onSubmit(content, replyTo.id)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ marginTop: 10, padding: '10px 12px', background: 'var(--bg3)', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
      <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 8 }}>
        回复 <strong style={{ color: 'var(--text)' }}>@{replyTo.authorDisplayName || replyTo.authorUsername}</strong>
      </div>
      <Editor key={editorKey} onChange={setContent} placeholder="写下你的回复..." />
      <div style={{ display: 'flex', gap: 8, marginTop: 8, justifyContent: 'flex-end' }}>
        <button className="btn-ghost btn-sm" onClick={onCancel}>取消</button>
        <button className="btn-primary btn-sm" onClick={handleSubmit} disabled={submitting}>
          {submitting ? '发布中...' : '回复'}
        </button>
      </div>
    </div>
  )
}

/* ===== Single comment card ===== */
function CommentCard({ post, replyingToUsername, currentUserId, currentUserRole, threadLocked, onSubmitReply, onDelete, onImageClick }: {
  post: PostWithAuthor
  replyingToUsername?: string   // set when this is a deep reply, shows "回复 @xxx"
  currentUserId?: number
  currentUserRole?: string
  threadLocked: boolean
  onSubmitReply: (content: string, parentId: number) => Promise<void>
  onDelete: (id: number) => void
  onImageClick: (src: string) => void
}) {
  const [reaction, setReaction] = useState<ReactionState>({ likes: 0, dislikes: 0, myReaction: null })
  const [editing, setEditing] = useState(false)
  const [editContent, setEditContent] = useState(post.content)
  const [replying, setReplying] = useState(false)
  const { show } = useToast()

  useEffect(() => {
    if (!currentUserId) return
    api.get<ReactionState>(`/reactions?postId=${post.id}`).then(setReaction).catch(() => {})
  }, [post.id, currentUserId])

  async function vote(type: 'like' | 'dislike') {
    if (!currentUserId) return
    try {
      const res = await api.post<ReactionState>('/reactions', { postId: post.id, type })
      setReaction(res)
    } catch {}
  }

  async function saveEdit() {
    try {
      await api.patch(`/posts/${post.id}`, { content: editContent })
      show('编辑成功', 'success')
      post.content = editContent
      setEditing(false)
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '编辑失败', 'error')
    }
  }

  function handleContentClick(e: React.MouseEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement
    if (t.tagName === 'IMG') { e.preventDefault(); onImageClick((t as HTMLImageElement).src) }
  }

  const canEdit = currentUserId === post.userId || currentUserRole === 'superadmin' || currentUserRole === 'moderator'
  const score = reaction.likes - reaction.dislikes

  return (
    <div className="comment-card">
      {currentUserId ? (
        <VoteColumn score={score} myVote={reaction.myReaction} onVote={vote} size="sm" />
      ) : (
        <div className="comment-vote">
          <span style={{ fontSize: 14, color: 'var(--text2)' }}>▲</span>
          <span className="vote-score">{score}</span>
          <span style={{ fontSize: 14, color: 'var(--text2)' }}>▼</span>
        </div>
      )}

      <div className="comment-body">
        <div className="comment-header">
          <Avatar username={post.authorUsername} avatarUrl={post.authorAvatarUrl} size={22} />
          <Link
            to={`/u/${post.userId}`}
            className={`comment-author${post.authorRole !== 'user' ? ' is-admin' : ''}`}
            style={{ textDecoration: 'none' }}
          >
            {post.authorDisplayName || post.authorUsername}
          </Link>
          {post.authorRole === 'superadmin' && (
            <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 700 }}>管理员</span>
          )}
          {post.authorRole === 'moderator' && (
            <span style={{ fontSize: 11, color: 'var(--blue)', fontWeight: 700 }}>版主</span>
          )}
          {/* Show who this is replying to for deep replies */}
          {replyingToUsername && (
            <span style={{ fontSize: 12, color: 'var(--text2)' }}>
              → <span style={{ color: 'var(--blue)' }}>@{replyingToUsername}</span>
            </span>
          )}
          <span className="comment-time">{timeAgo(post.createdAt)}</span>
        </div>

        {editing ? (
          <div>
            <Editor content={post.content} onChange={setEditContent} placeholder="编辑内容..." />
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button className="btn-primary btn-sm" onClick={saveEdit}>保存</button>
              <button className="btn-ghost btn-sm" onClick={() => setEditing(false)}>取消</button>
            </div>
          </div>
        ) : (
          <div className="comment-content" dangerouslySetInnerHTML={{ __html: post.content }} onClick={handleContentClick} />
        )}

        <div className="comment-actions">
          {currentUserId && !threadLocked && (
            <button className="action-btn" onClick={() => setReplying((r) => !r)}>
              💬 {replying ? '取消' : '回复'}
            </button>
          )}
          {canEdit && (
            <>
              <button className="action-btn" onClick={() => setEditing((e) => !e)}>
                ✏️ {editing ? '取消' : '编辑'}
              </button>
              <button className="action-btn" style={{ color: 'var(--danger)' }} onClick={() => onDelete(post.id)}>
                🗑 删除
              </button>
            </>
          )}
        </div>

        {replying && (
          <InlineReplyBox
            replyTo={post}
            onSubmit={async (content, parentId) => {
              await onSubmitReply(content, parentId)
              setReplying(false)
            }}
            onCancel={() => setReplying(false)}
          />
        )}
      </div>
    </div>
  )
}

/* ===== Build threaded comment tree ===== */
function buildThreaded(comments: PostWithAuthor[]): Array<{ top: PostWithAuthor; descendants: PostWithAuthor[] }> {
  // byId not needed here
  const childrenOf = new Map<number, PostWithAuthor[]>()

  for (const post of comments) {
    if (post.parentPostId) {
      if (!childrenOf.has(post.parentPostId)) childrenOf.set(post.parentPostId, [])
      childrenOf.get(post.parentPostId)!.push(post)
    }
  }

  const topLevel = comments.filter((p) => !p.parentPostId)

  return topLevel.map((top) => {
    // BFS to collect all descendants in chronological order
    const descendants: PostWithAuthor[] = []
    const queue = [...(childrenOf.get(top.id) ?? [])]
    while (queue.length) {
      const node = queue.shift()!
      descendants.push(node)
      queue.push(...(childrenOf.get(node.id) ?? []))
    }
    return { top, descendants }
  })
}

/* ===== Main thread page ===== */
export function ThreadPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { show } = useToast()
  const [thread, setThread] = useState<ThreadDetail | null>(null)
  const [posts, setPosts] = useState<PostWithAuthor[]>([])
  const [pagination, setPagination] = useState<PaginationType | null>(null)
  const [page, setPage] = useState(1)
  const [rootReplyContent, setRootReplyContent] = useState('')
  const [rootEditorKey, setRootEditorKey] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null)
  const [opReaction, setOpReaction] = useState<ReactionState>({ likes: 0, dislikes: 0, myReaction: null })
  const [editingOp, setEditingOp] = useState(false)
  const [editOpTitle, setEditOpTitle] = useState('')
  const [editOpContent, setEditOpContent] = useState('')

  const loadPosts = useCallback(() => {
    if (!id) return
    api.get<{ posts: PostWithAuthor[]; pagination: PaginationType }>(
      `/posts?threadId=${id}&page=${page}&limit=100`
    ).then((r) => { setPosts(r.posts); setPagination(r.pagination) })
  }, [id, page])

  useEffect(() => {
    if (!id) return
    api.get<{ thread: ThreadDetail }>(`/threads/${id}`)
      .then((r) => setThread(r.thread))
      .catch(() => navigate('/'))
  }, [id])

  useEffect(() => {
    if (!thread) return
    const raw = thread.firstPostContent ?? posts[0]?.content ?? ''
    const description = stripHtml(raw).slice(0, 200) || `#${thread.categoryName} · ${thread.authorDisplayName || thread.authorUsername}`
    const img = firstImageSrc(raw)
    setPageMeta({
      title: thread.title,
      description,
      image: img ? absoluteUrl(img) : null,
      url: threadShareUrl(thread.id),
      type: 'article',
    })
    return () => setPageMeta({})
  }, [thread, posts])

  useEffect(() => { loadPosts() }, [loadPosts])

  useEffect(() => {
    if (!user || posts.length === 0) return
    api.get<ReactionState>(`/reactions?postId=${posts[0].id}`).then(setOpReaction).catch(() => {})
  }, [posts, user])

  async function voteOp(type: 'like' | 'dislike') {
    if (!user || posts.length === 0) return
    try {
      const res = await api.post<ReactionState>('/reactions', { postId: posts[0].id, type })
      setOpReaction(res)
    } catch {}
  }

  async function submitReply(content: string, parentPostId?: number) {
    await api.post('/posts', { threadId: Number(id), content, parentPostId })
    show('回复成功！', 'success')
    loadPosts()
  }

  async function submitRootReply() {
    if (!rootReplyContent || rootReplyContent === '<p></p>') return
    setSubmitting(true)
    try {
      await submitReply(rootReplyContent)
      setRootReplyContent('')
      setRootEditorKey((k) => k + 1)
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '发布失败', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  async function togglePin() {
    if (!thread) return
    try {
      const res = await api.patch<{ thread: ThreadDetail }>(`/threads/${id}`, { isPinned: !thread.isPinned })
      setThread(res.thread)
      show(res.thread.isPinned ? '已置顶' : '已取消置顶', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '操作失败', 'error')
    }
  }

  async function toggleLock() {
    if (!thread) return
    try {
      const res = await api.patch<{ thread: ThreadDetail }>(`/threads/${id}`, { isLocked: !thread.isLocked })
      setThread(res.thread)
      show(res.thread.isLocked ? '已锁定' : '已解除锁定', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '操作失败', 'error')
    }
  }

  async function deleteThread() {
    if (!confirm('确认删除整个帖子？此操作不可撤销。')) return
    try {
      await api.delete(`/threads/${id}`)
      show('帖子已删除', 'success')
      navigate(`/c/${thread?.categorySlug ?? ''}`)
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '删除失败', 'error')
    }
  }

  async function deletePost(postId: number) {
    if (!confirm('确认删除这条评论？')) return
    try {
      await api.delete(`/posts/${postId}`)
      show('已删除', 'success')
      loadPosts()
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '删除失败', 'error')
    }
  }

  async function saveOpEdit() {
    if (!opPost) return
    try {
      await api.patch(`/posts/${opPost.id}`, { content: editOpContent })
      show('编辑成功', 'success')
      setEditingOp(false)
      loadPosts()
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '编辑失败', 'error')
    }
  }

  if (!thread) return <div className="spinner">加载中...</div>

  const opPost = posts[0]
  const comments = posts.slice(1)
  const opScore = opReaction.likes - opReaction.dislikes

  // Build comment tree: top-level + their descendants (all nested, BFS order)
  const postById = new Map(posts.map((p) => [p.id, p]))
  const threaded = buildThreaded(comments)

  const commonCardProps = {
    currentUserId: user?.id,
    currentUserRole: user?.role,
    threadLocked: thread.isLocked,
    onSubmitReply: submitReply,
    onDelete: deletePost,
    onImageClick: setLightboxSrc,
  }

  return (
    <div className="feed-layout">
      <div>
        {/* Breadcrumb */}
        <div className="breadcrumb">
          <Link to="/">首页</Link>
          <span>/</span>
          <Link to={`/c/${thread.categorySlug}`}>#{thread.categoryName}</Link>
          <span>/</span>
          <span style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {thread.title}
          </span>
        </div>

        {/* OP post */}
        <div className="post-detail-card">
          {user ? (
            <VoteColumn score={opScore} myVote={opReaction.myReaction} onVote={voteOp} />
          ) : (
            <div className="post-detail-vote">
              <span style={{ fontSize: 20, color: 'var(--text2)' }}>▲</span>
              <span className="vote-score" style={{ fontSize: 14 }}>{opScore}</span>
              <span style={{ fontSize: 20, color: 'var(--text2)' }}>▼</span>
            </div>
          )}
          <div className="post-detail-body">
            <div className="post-detail-meta">
              <Link to={`/c/${thread.categorySlug}`} style={{ fontWeight: 700, color: 'var(--text)' }}>
                #{thread.categoryName}
              </Link>
              <span>·</span>
              <Link to={`/u/${thread.userId}`} className="user-link" onClick={(e) => e.stopPropagation()}>
                发布者：{thread.authorDisplayName || thread.authorUsername}
              </Link>
              <span>·</span>
              <span>{timeAgo(thread.createdAt)}</span>
              <span>·</span>
              <span>👁 {thread.viewCount} 次浏览</span>
              {thread.isPinned && <span className="badge badge-pin">📌 置顶</span>}
              {thread.isLocked && <span className="badge badge-lock">🔒 已锁定</span>}
            </div>
            {editingOp ? (
              <div>
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <input value={editOpTitle} onChange={(e) => setEditOpTitle(e.target.value)} style={{ fontWeight: 700, fontSize: 16 }} maxLength={200} />
                </div>
                <Editor content={editOpContent} onChange={setEditOpContent} placeholder="编辑内容..." />
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button className="btn-primary btn-sm" onClick={saveOpEdit}>保存</button>
                  <button className="btn-ghost btn-sm" onClick={() => setEditingOp(false)}>取消</button>
                </div>
              </div>
            ) : (
              <>
                <div className="post-detail-title">{thread.title}</div>
                {opPost && (
                  <div
                    className="post-detail-content"
                    dangerouslySetInnerHTML={{ __html: opPost.content }}
                    onClick={(e) => {
                      const t = e.target as HTMLElement
                      if (t.tagName === 'IMG') setLightboxSrc((t as HTMLImageElement).src)
                    }}
                  />
                )}
              </>
            )}
            <div className="post-detail-actions">
              <button className="action-btn">💬 {thread.replyCount} 条评论</button>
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
              {(user?.role === 'superadmin' || user?.role === 'moderator') && (
                <>
                  <button
                    className="action-btn"
                    style={{ color: thread.isPinned ? 'var(--warn)' : 'var(--text2)' }}
                    onClick={togglePin}
                  >
                    📌 {thread.isPinned ? '取消置顶' : '置顶'}
                  </button>
                  <button
                    className="action-btn"
                    style={{ color: thread.isLocked ? 'var(--blue)' : 'var(--text2)' }}
                    onClick={toggleLock}
                  >
                    🔒 {thread.isLocked ? '解除锁定' : '锁定'}
                  </button>
                </>
              )}
              {(user?.id === thread.userId || user?.role === 'superadmin' || user?.role === 'moderator') && (
                <>
                  <button className="action-btn" onClick={() => { setEditOpTitle(thread.title); setEditOpContent(opPost?.content ?? ''); setEditingOp(true) }}>
                    ✏️ 编辑帖子
                  </button>
                  <button className="action-btn" style={{ color: 'var(--danger)' }} onClick={deleteThread}>
                    🗑 删除帖子
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Root reply box */}
        {user && !thread.isLocked && (
          <div className="reply-box">
            <div style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 8 }}>
              以 <strong style={{ color: 'var(--text)' }}>{user.displayName || user.username}</strong> 的身份发表评论
            </div>
            <Editor key={rootEditorKey} onChange={setRootReplyContent} placeholder="写下你的评论..." />
            <div style={{ display: 'flex', gap: 8, marginTop: 10, justifyContent: 'flex-end' }}>
              <button className="btn-ghost btn-sm" onClick={() => { setRootReplyContent(''); setRootEditorKey((k) => k + 1) }}>
                取消
              </button>
              <button className="btn-primary btn-sm" onClick={submitRootReply} disabled={submitting}>
                {submitting ? '发布中...' : '发布评论'}
              </button>
            </div>
          </div>
        )}

        {thread.isLocked && (
          <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text2)', background: 'var(--bg2)', borderRadius: 'var(--radius)', border: '1px solid var(--border)', marginTop: 12 }}>
            🔒 该帖子已锁定，无法发表评论
          </div>
        )}

        {/* Threaded comments */}
        {threaded.length > 0 && (
          <div className="comments-section" style={{ marginTop: 16 }}>
            <div className="comments-header">💬 {thread.replyCount} 条评论</div>

            {threaded.map(({ top, descendants }) => (
              <div key={top.id} style={{ marginBottom: 8 }}>
                {/* Top-level comment */}
                <CommentCard post={top} {...commonCardProps} />

                {/* All replies, nested under it with one level of indent */}
                {descendants.length > 0 && (
                  <div style={{ marginLeft: 20, borderLeft: '2px solid var(--border)', paddingLeft: 0 }}>
                    {descendants.map((reply) => {
                      // If replying to a descendant (not the top comment), show @mention
                      const replyingToParent = reply.parentPostId !== top.id ? postById.get(reply.parentPostId!) : undefined
                      const replyingToUsername = replyingToParent
                        ? (replyingToParent.authorDisplayName || replyingToParent.authorUsername)
                        : undefined
                      return (
                        <CommentCard
                          key={reply.id}
                          post={reply}
                          replyingToUsername={replyingToUsername}
                          {...commonCardProps}
                        />
                      )
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <Pagination page={page} totalPages={pagination.totalPages} onChange={setPage} />
        )}
      </div>

      {/* Sidebar */}
      <aside className="feed-sidebar">
        <div className="sidebar-widget">
          <div className="sidebar-widget-header">关于 #{thread.categoryName}</div>
          <div className="sidebar-widget-body">
            <div style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 12 }}>
              浏览 <Link to={`/c/${thread.categorySlug}`} style={{ color: 'var(--blue)' }}>#{thread.categoryName}</Link> 版块的更多内容
            </div>
            <Link to={`/c/${thread.categorySlug}/new`}>
              <button className="btn-ghost" style={{ width: '100%', borderRadius: 20 }}>+ 发布新帖子</button>
            </Link>
          </div>
        </div>

        <div className="sidebar-widget">
          <div className="sidebar-widget-header">帖子信息</div>
          <div className="sidebar-widget-body">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
              <span style={{ color: 'var(--text2)' }}>作者</span>
              <Link to={`/u/${thread.userId}`} className="user-link" style={{ fontWeight: 600 }}>
                {thread.authorDisplayName || thread.authorUsername}
              </Link>
            </div>
            {[
              ['发布时间', timeAgo(thread.createdAt)],
              ['浏览次数', `${thread.viewCount}`],
              ['评论数', `${thread.replyCount}`],
              ['状态', thread.isLocked ? '🔒 已锁定' : thread.isPinned ? '📌 置顶' : '正常'],
            ].map(([label, val]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                <span style={{ color: 'var(--text2)' }}>{label}</span>
                <span style={{ fontWeight: 600 }}>{val}</span>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {lightboxSrc && <Lightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />}
    </div>
  )
}
