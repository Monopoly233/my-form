import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { ThreadCard } from '../components/ThreadCard'
import { Pagination } from '../components/Pagination'
import { useAuth } from '../store/auth'
import type { Category, ThreadListItem, Pagination as PaginationType } from '@my-forum/shared'

type ThreadWithExtra = ThreadListItem & {
  firstPostContent?: string
  firstPostId?: number
  score?: number
  categoryName?: string
  categorySlug?: string
}

const ICONS = ['💬', '🔧', '🎮', '📢', '🌐', '💡', '🤝', '📚']

export function Home() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [threads, setThreads] = useState<ThreadWithExtra[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [pagination, setPagination] = useState<PaginationType | null>(null)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<'hot' | 'new' | 'top'>('new')
  const [loading, setLoading] = useState(true)

  // Site settings
  const [homeTitle, setHomeTitle] = useState('🏠 论坛首页')
  const [homeDesc, setHomeDesc] = useState('欢迎来到论坛！在这里分享你的想法、问题和内容。')
  const [editingHome, setEditingHome] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')

  useEffect(() => {
    api.get<{ categories: Category[] }>('/categories').then((r) => setCategories(r.categories))
    api.get<{ settings: Record<string, string> }>('/settings').then((r) => {
      if (r.settings.home_title) setHomeTitle(r.settings.home_title)
      if (r.settings.home_description) setHomeDesc(r.settings.home_description)
    })
  }, [])

  async function saveHomeSettings() {
    try {
      const res = await api.patch<{ settings: Record<string, string> }>('/settings', {
        home_title: editTitle,
        home_description: editDesc,
      })
      if (res.settings.home_title) setHomeTitle(res.settings.home_title)
      if (res.settings.home_description) setHomeDesc(res.settings.home_description)
      setEditingHome(false)
    } catch (e: unknown) {
      console.error(e)
    }
  }

  useEffect(() => {
    setLoading(true)
    api.get<{ threads: ThreadWithExtra[]; pagination: PaginationType }>(
      `/threads?page=${page}&limit=25&sort=${sort}`
    ).then((r) => {
      setThreads(r.threads)
      setPagination(r.pagination)
    }).finally(() => setLoading(false))
  }, [page, sort])

  function changeSort(s: 'hot' | 'new' | 'top') {
    setSort(s)
    setPage(1)
  }

  return (
    <div className="feed-layout">
      {/* Main feed */}
      <div>
        {/* Create post bar */}
        {user && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '8px 12px', marginBottom: 10 }}>
            <div onClick={() => navigate(`/u/${user.id}`)} style={{ width: 38, height: 38, borderRadius: '50%', background: 'var(--bg3)', border: '1px dashed var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer' }}>👤</div>
            <input
              readOnly
              placeholder="发布新帖子..."
              onClick={() => categories[0] && navigate(`/c/${categories[0].slug}/new`)}
              style={{ cursor: 'pointer', background: 'var(--bg3)', borderRadius: 'var(--radius)' }}
            />
          </div>
        )}

        {/* Sort bar */}
        <div className="sort-bar">
          <button className={`sort-btn${sort === 'hot' ? ' active' : ''}`} onClick={() => changeSort('hot')}>🔥 热门</button>
          <button className={`sort-btn${sort === 'new' ? ' active' : ''}`} onClick={() => changeSort('new')}>✨ 最新</button>
          <button className={`sort-btn${sort === 'top' ? ' active' : ''}`} onClick={() => changeSort('top')}>🏆 精华</button>
        </div>

        {loading ? (
          <div className="spinner">加载中...</div>
        ) : threads.length === 0 ? (
          <div className="empty">暂无帖子，来发第一帖吧！</div>
        ) : (
          <>
            {threads.map((t) => <ThreadCard key={t.id} thread={t} />)}
            {pagination && (
              <Pagination page={page} totalPages={pagination.totalPages} onChange={setPage} />
            )}
          </>
        )}
      </div>

      {/* Sidebar */}
      <aside className="feed-sidebar">
        {/* Home widget */}
        <div className="sidebar-widget">
          <div style={{ background: 'linear-gradient(135deg, var(--accent) 0%, #0f5132 100%)', height: 60, borderRadius: 'var(--radius) var(--radius) 0 0' }} />
          <div className="sidebar-widget-body">
            {editingHome ? (
              <>
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <label style={{ fontSize: 12 }}>标题</label>
                  <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} style={{ marginBottom: 0 }} />
                </div>
                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label style={{ fontSize: 12 }}>描述</label>
                  <textarea value={editDesc} onChange={(e) => setEditDesc(e.target.value)} rows={3} />
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn-primary btn-sm" onClick={saveHomeSettings}>保存</button>
                  <button className="btn-ghost btn-sm" onClick={() => setEditingHome(false)}>取消</button>
                </div>
              </>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>{homeTitle}</div>
                  {user?.role === 'superadmin' && (
                    <button className="btn-ghost btn-xs" onClick={() => { setEditTitle(homeTitle); setEditDesc(homeDesc); setEditingHome(true) }}>✏️</button>
                  )}
                </div>
                <p style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 14, lineHeight: 1.5 }}>{homeDesc}</p>
                {user ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button
                      className="btn-primary"
                      style={{ width: '100%', borderRadius: 20 }}
                      onClick={() => categories[0] && navigate(`/c/${categories[0].slug}/new`)}
                    >
                      + 发布新帖子
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button className="btn-primary" style={{ width: '100%', borderRadius: 20 }} onClick={() => navigate('/register')}>
                      注册加入
                    </button>
                    <button className="btn-ghost" style={{ width: '100%', borderRadius: 20 }} onClick={() => navigate('/login')}>
                      登录
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Communities */}
        <div className="sidebar-widget">
          <div className="sidebar-widget-header">🌐 热门版块</div>
          <div className="sidebar-widget-body" style={{ padding: '8px 16px' }}>
            {categories.map((cat, i) => (
              <div
                key={cat.id}
                className="community-list-item"
                onClick={() => navigate(`/c/${cat.slug}`)}
              >
                <span className="community-rank">{i + 1}</span>
                <div className="community-icon">{ICONS[i % ICONS.length]}</div>
                <div>
                  <div className="community-name">#{cat.name}</div>
                  {cat.description && (
                    <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 1 }}>
                      {cat.description.slice(0, 50)}{cat.description.length > 50 ? '...' : ''}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {categories.length === 0 && (
              <p style={{ color: 'var(--text2)', fontSize: 13 }}>暂无版块</p>
            )}
          </div>
        </div>

        {/* Footer links */}
        <div style={{ fontSize: 11, color: 'var(--text2)', padding: '0 4px', lineHeight: 2 }}>
          <span style={{ marginRight: 10 }}>关于</span>
          <span style={{ marginRight: 10 }}>帮助</span>
          <span style={{ marginRight: 10 }}>隐私政策</span>
          <span>用户协议</span>
          <div style={{ marginTop: 4 }}>© 2025 论坛. All rights reserved.</div>
        </div>
      </aside>
    </div>
  )
}
