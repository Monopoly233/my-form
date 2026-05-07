import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { api } from '../lib/api'
import { Editor } from '../components/Editor'
import { useToast } from '../store/toast'
import { useAuth } from '../store/auth'
import type { Category } from '@my-forum/shared'

export function NewThread() {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const { show } = useToast()
  const { user } = useAuth()
  const [category, setCategory] = useState<Category | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) { navigate('/login'); return }
    api.get<{ category: Category }>(`/categories/${slug}`)
      .then((r) => setCategory(r.category))
      .catch(() => navigate('/'))
  }, [slug, user])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) { setError('请填写标题'); return }
    if (!content || content === '<p></p>') { setError('请填写内容'); return }
    if (!category) return
    setError('')
    setSubmitting(true)
    try {
      const res = await api.post<{ thread: { id: number } }>('/threads', {
        categoryId: category.id,
        title: title.trim(),
        content,
      })
      show('发帖成功！', 'success')
      navigate(`/t/${res.thread.id}`)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '发帖失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ maxWidth: 700, margin: '0 auto' }}>
      <div className="breadcrumb">
        <Link to="/">首页</Link>
        <span>/</span>
        <Link to={`/c/${slug}`}>{category?.name ?? '...'}</Link>
        <span>/</span>
        <span>发新帖</span>
      </div>

      <div className="page-header">
        <h1>发新帖</h1>
      </div>

      <div className="card">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>标题</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="帖子标题..." maxLength={200} />
          </div>
          <div className="form-group">
            <label>内容</label>
            <Editor onChange={setContent} placeholder="分享你的想法，可插入图片..." />
          </div>
          {error && <p className="error-msg">{error}</p>}
          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? '发布中...' : '发布帖子'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => navigate(`/c/${slug}`)}>取消</button>
          </div>
        </form>
      </div>
    </div>
  )
}
