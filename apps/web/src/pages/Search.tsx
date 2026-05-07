import { useEffect, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { timeAgo } from '../lib/time'
import { Pagination } from '../components/Pagination'

type SearchResult = {
  type: 'thread' | 'post'
  ref_id: number
  thread_id: number
  title: string
  author_username: string
  created_at: string
  excerpt: string
}

export function Search() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const q = params.get('q') ?? ''
  const [results, setResults] = useState<SearchResult[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!q || q.length < 2) return
    setLoading(true)
    setError('')
    api.get<{ results: SearchResult[]; pagination: { total: number; totalPages: number } }>(
      `/search?q=${encodeURIComponent(q)}&page=${page}&limit=20`
    ).then((r) => {
      setResults(r.results)
      setTotal(r.pagination.total)
    }).catch((e: unknown) => {
      setError(e instanceof Error ? e.message : '搜索失败')
    }).finally(() => setLoading(false))
  }, [q, page])

  return (
    <div>
      <div className="page-header">
        <h1>搜索结果</h1>
        {q && <p>"{q}" — 共 {total} 条结果</p>}
      </div>

      {!q || q.length < 2 ? (
        <div className="empty">请输入至少 2 个字符进行搜索</div>
      ) : loading ? (
        <div className="spinner">搜索中...</div>
      ) : error ? (
        <div className="empty" style={{ color: 'var(--danger)' }}>{error}</div>
      ) : results.length === 0 ? (
        <div className="empty">没有找到关于 "{q}" 的结果</div>
      ) : (
        <>
          {results.map((r, i) => (
            <div key={i} className="search-result" onClick={() => navigate(`/t/${r.thread_id}`)}>
              <div className="search-result-type">{r.type === 'thread' ? '主题' : '回帖'}</div>
              {r.title && <div className="search-result-title">{r.title}</div>}
              <div className="search-result-excerpt" dangerouslySetInnerHTML={{ __html: r.excerpt }} />
              <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 6 }}>
                {r.author_username} · {timeAgo(r.created_at)}
              </div>
            </div>
          ))}
          <Pagination page={page} totalPages={Math.ceil(total / 20)} onChange={setPage} />
        </>
      )}
    </div>
  )
}
