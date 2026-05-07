import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { timeAgo } from '../lib/time'
import { useAuth } from '../store/auth'
import { useToast } from '../store/toast'
import type { Notification, Pagination as PaginationType } from '@my-forum/shared'

const TYPE_ICON: Record<string, string> = { reply: '↩', like: '👍', mention: '@' }
const TYPE_LABEL: Record<string, string> = { reply: '回复', like: '点赞', mention: '@提及' }

export function Notifications() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { show } = useToast()
  const [items, setItems] = useState<Notification[]>([])
  const [pagination, setPagination] = useState<PaginationType | null>(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) { navigate('/login'); return }
    load()
  }, [user, page])

  async function load() {
    setLoading(true)
    try {
      const res = await api.get<{ notifications: Notification[]; unreadCount: number; pagination: PaginationType }>(
        `/notifications?page=${page}&limit=20`
      )
      setItems(res.notifications)
      setUnreadCount(res.unreadCount)
      setPagination(res.pagination)
    } finally {
      setLoading(false)
    }
  }

  async function markAllRead() {
    try {
      await api.patch('/notifications/read-all')
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })))
      setUnreadCount(0)
      show('已全部标为已读', 'success')
    } catch {}
  }

  async function markRead(id: number) {
    await api.patch(`/notifications/${id}/read`).catch(() => {})
    setItems((prev) => prev.map((n) => n.id === id ? { ...n, isRead: true } : n))
    setUnreadCount((c) => Math.max(0, c - 1))
  }

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1>通知</h1>
          {unreadCount > 0 && <p>{unreadCount} 条未读</p>}
        </div>
        {unreadCount > 0 && (
          <button className="btn-ghost btn-sm" onClick={markAllRead}>全部标为已读</button>
        )}
      </div>

      {loading ? (
        <div className="spinner">加载中...</div>
      ) : items.length === 0 ? (
        <div className="empty">暂无通知</div>
      ) : (
        <div className="notif-list">
          {items.map((n) => (
            <div key={n.id} className={`notif-item ${n.isRead ? '' : 'unread'}`} onClick={() => { if (!n.isRead) markRead(n.id) }}>
              {!n.isRead && <div className="notif-dot" />}
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span title={TYPE_LABEL[n.type]}>{TYPE_ICON[n.type]}</span>
                  <span className="notif-text">{n.content}</span>
                </div>
                <div className="notif-time">{timeAgo(n.createdAt)}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="pagination" style={{ marginTop: 20 }}>
          <button onClick={() => setPage((p) => p - 1)} disabled={page === 1}>‹</button>
          <span style={{ padding: '6px 12px', color: 'var(--text2)', fontSize: 13 }}>{page} / {pagination.totalPages}</span>
          <button onClick={() => setPage((p) => p + 1)} disabled={page === pagination.totalPages}>›</button>
        </div>
      )}
    </div>
  )
}
