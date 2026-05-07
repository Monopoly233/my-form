import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { Avatar } from '../components/Avatar'
import { Pagination } from '../components/Pagination'
import { ThreadCard } from '../components/ThreadCard'
import { timeAgo } from '../lib/time'
import type { ThreadListItem, Pagination as PaginationType } from '@my-forum/shared'

type PublicUser = {
  id: number
  username: string
  displayName: string | null
  avatarUrl: string | null
  role: string
  createdAt: string
}

type ThreadWithExtra = ThreadListItem & {
  firstPostContent?: string
  firstPostId?: number
  score?: number
  categoryName?: string
  categorySlug?: string
}

const ROLE_LABEL: Record<string, { text: string; color: string }> = {
  superadmin: { text: '管理员', color: 'var(--accent)' },
  moderator: { text: '版主', color: 'var(--blue)' },
}

export function UserProfilePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [user, setUser] = useState<PublicUser | null>(null)
  const [threads, setThreads] = useState<ThreadWithExtra[]>([])
  const [pagination, setPagination] = useState<PaginationType | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    api.get<{ user: PublicUser }>(`/users/${id}`)
      .then((r) => setUser(r.user))
      .catch(() => navigate('/'))
  }, [id])

  useEffect(() => {
    if (!id) return
    setLoading(true)
    api.get<{ threads: ThreadWithExtra[]; pagination: PaginationType }>(
      `/users/${id}/threads?page=${page}&limit=20`
    ).then((r) => {
      setThreads(r.threads)
      setPagination(r.pagination)
    }).finally(() => setLoading(false))
  }, [id, page])

  if (!user) return <div className="spinner">加载中...</div>

  const displayName = user.displayName || user.username
  const roleInfo = ROLE_LABEL[user.role]

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      {/* Profile card */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 16 }}>
        <Avatar username={user.username} avatarUrl={user.avatarUrl} size={72} />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: 22, fontWeight: 800 }}>{displayName}</span>
            {roleInfo && (
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 10,
                background: roleInfo.color, color: '#fff',
              }}>
                {roleInfo.text}
              </span>
            )}
          </div>
          {user.displayName && (
            <div style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 4 }}>@{user.username}</div>
          )}
          <div style={{ fontSize: 13, color: 'var(--text2)' }}>注册于 {timeAgo(user.createdAt)}</div>
        </div>
      </div>

      {/* Thread feed */}
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text2)', marginBottom: 10 }}>发布的帖子</div>

      {loading ? (
        <div className="spinner">加载中...</div>
      ) : threads.length === 0 ? (
        <div className="empty">该用户还没有发布任何帖子</div>
      ) : (
        <>
          {threads.map((t) => <ThreadCard key={t.id} thread={t} />)}
          {pagination && <Pagination page={page} totalPages={pagination.totalPages} onChange={setPage} />}
        </>
      )}
    </div>
  )
}
