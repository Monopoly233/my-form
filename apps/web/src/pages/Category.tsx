import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { api } from '../lib/api'
import { Pagination } from '../components/Pagination'
import { ThreadCard } from '../components/ThreadCard'
import { useAuth } from '../store/auth'
import { useToast } from '../store/toast'
import type { Category, ThreadListItem, Pagination as PaginationType } from '@my-forum/shared'

type ThreadWithExtra = ThreadListItem & {
  firstPostContent?: string
  firstPostId?: number
  score?: number
  categoryName?: string
  categorySlug?: string
}

const DEFAULT_RULES = '保持友善，尊重他人\n不发布垃圾信息\n遵守社区准则\n分享有价值的内容'

export function CategoryPage() {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { show } = useToast()
  const [category, setCategory] = useState<Category | null>(null)
  const [threads, setThreads] = useState<ThreadWithExtra[]>([])
  const [pagination, setPagination] = useState<PaginationType | null>(null)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<'hot' | 'new' | 'top'>('new')
  const [loading, setLoading] = useState(true)
  const [editingRules, setEditingRules] = useState(false)
  const [rulesText, setRulesText] = useState('')
  const [savingRules, setSavingRules] = useState(false)

  useEffect(() => {
    api.get<{ category: Category }>(`/categories/${slug}`)
      .then((r) => {
        setCategory(r.category)
        setRulesText(r.category.rules ?? DEFAULT_RULES)
      })
      .catch(() => navigate('/'))
  }, [slug])

  useEffect(() => {
    if (!category) return
    setLoading(true)
    api.get<{ threads: ThreadWithExtra[]; pagination: PaginationType }>(
      `/threads?categoryId=${category.id}&page=${page}&limit=25&sort=${sort}`
    ).then((r) => {
      setThreads(r.threads)
      setPagination(r.pagination)
    }).finally(() => setLoading(false))
  }, [category, page, sort])

  function changeSort(s: 'hot' | 'new' | 'top') {
    setSort(s)
    setPage(1)
  }

  async function saveRules() {
    if (!category) return
    setSavingRules(true)
    try {
      const res = await api.patch<{ category: Category }>(`/categories/${category.id}`, { rules: rulesText })
      setCategory(res.category)
      setEditingRules(false)
      show('规则已更新', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '保存失败', 'error')
    } finally {
      setSavingRules(false)
    }
  }

  const rules = (category?.rules ?? DEFAULT_RULES).split('\n').filter(Boolean)

  return (
    <div>
      {/* Subreddit header */}
      <div className="subreddit-header" style={{ marginBottom: 20 }}>
        <div className="subreddit-banner" />
        <div className="subreddit-header-body">
          <div className="subreddit-icon">
            {category?.name ? category.name[0].toUpperCase() : '?'}
          </div>
          <div className="subreddit-info">
            <div className="subreddit-name">{category?.name ?? '...'}</div>
            <div className="subreddit-slug">#{slug}</div>
            {category?.description && (
              <p style={{ fontSize: 13, color: 'var(--text2)', marginTop: 6 }}>{category.description}</p>
            )}
            <div className="subreddit-stats">
              <div>
                <div className="subreddit-stat-val">{pagination?.total ?? '—'}</div>
                <div className="subreddit-stat-label">帖子</div>
              </div>
            </div>
          </div>
          {user && (
            <button
              className="btn-primary"
              style={{ borderRadius: 20, flexShrink: 0 }}
              onClick={() => navigate(`/c/${slug}/new`)}
            >
              + 发帖
            </button>
          )}
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="breadcrumb" style={{ marginBottom: 12 }}>
        <Link to="/">首页</Link>
        <span>/</span>
        <span>#{category?.name ?? slug}</span>
      </div>

      <div className="feed-layout">
        {/* Post feed */}
        <div>
          <div className="sort-bar">
            <button className={`sort-btn${sort === 'hot' ? ' active' : ''}`} onClick={() => changeSort('hot')}>🔥 热门</button>
            <button className={`sort-btn${sort === 'new' ? ' active' : ''}`} onClick={() => changeSort('new')}>✨ 最新</button>
            <button className={`sort-btn${sort === 'top' ? ' active' : ''}`} onClick={() => changeSort('top')}>🏆 精华</button>
          </div>

          {loading ? (
            <div className="spinner">加载中...</div>
          ) : threads.length === 0 ? (
            <div className="empty">
              <div style={{ fontSize: 40, marginBottom: 12 }}>📭</div>
              <div>这里还没有帖子，来发第一帖吧！</div>
              {user && (
                <button
                  className="btn-primary"
                  style={{ marginTop: 16, borderRadius: 20 }}
                  onClick={() => navigate(`/c/${slug}/new`)}
                >
                  + 发布帖子
                </button>
              )}
            </div>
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
          <div className="sidebar-widget">
            <div className="sidebar-widget-header">关于 #{category?.name}</div>
            <div className="sidebar-widget-body">
              {category?.description ? (
                <p style={{ fontSize: 14, color: 'var(--text2)', marginBottom: 14, lineHeight: 1.6 }}>
                  {category.description}
                </p>
              ) : (
                <p style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 14 }}>欢迎来到本版块！</p>
              )}
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '4px 0' }}>
                  <span style={{ color: 'var(--text2)' }}>帖子总数</span>
                  <span style={{ fontWeight: 700 }}>{pagination?.total ?? '—'}</span>
                </div>
              </div>
              {user && (
                <button
                  className="btn-primary"
                  style={{ width: '100%', borderRadius: 20 }}
                  onClick={() => navigate(`/c/${slug}/new`)}
                >
                  + 发布帖子
                </button>
              )}
            </div>
          </div>

          {/* Rules widget */}
          <div className="sidebar-widget">
            <div className="sidebar-widget-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>版块规则</span>
              {user?.role === 'superadmin' && !editingRules && (
                <button
                  className="btn-ghost btn-xs"
                  onClick={() => setEditingRules(true)}
                >
                  ✏️ 编辑
                </button>
              )}
            </div>
            <div className="sidebar-widget-body">
              {editingRules ? (
                <div>
                  <textarea
                    value={rulesText}
                    onChange={(e) => setRulesText(e.target.value)}
                    rows={8}
                    style={{ fontSize: 13, marginBottom: 10 }}
                    placeholder="每行一条规则..."
                  />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn-primary btn-sm" onClick={saveRules} disabled={savingRules}>
                      {savingRules ? '保存中...' : '保存'}
                    </button>
                    <button className="btn-ghost btn-sm" onClick={() => {
                      setRulesText(category?.rules ?? DEFAULT_RULES)
                      setEditingRules(false)
                    }}>
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                rules.map((rule, i) => (
                  <div
                    key={i}
                    style={{
                      display: 'flex', gap: 10, padding: '6px 0',
                      borderBottom: i < rules.length - 1 ? '1px solid var(--border)' : 'none',
                      fontSize: 13,
                    }}
                  >
                    <span style={{ fontWeight: 700, color: 'var(--accent)', flexShrink: 0 }}>{i + 1}.</span>
                    <span>{rule}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
