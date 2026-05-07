import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useToast } from '../../store/toast'
import type { Category } from '@my-forum/shared'

type ModeratorAssignment = {
  id: number
  userId: number
  categoryId: number
  username: string
  email: string
  categoryName: string
  categorySlug: string
  createdAt: string
}

export function AdminModerators() {
  const { show } = useToast()
  const [assignments, setAssignments] = useState<ModeratorAssignment[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)

  // Assign form
  const [assigning, setAssigning] = useState(false)
  const [searchUser, setSearchUser] = useState('')
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null)
  const [selectedUsername, setSelectedUsername] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | ''>('')
  const [userResults, setUserResults] = useState<{ id: number; username: string; email: string }[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    Promise.all([
      api.get<{ moderators: ModeratorAssignment[] }>('/admin/moderators'),
      api.get<{ categories: Category[] }>('/admin/categories'),
    ]).then(([m, c]) => {
      setAssignments(m.moderators)
      setCategories(c.categories)
    }).finally(() => setLoading(false))
  }, [])

  async function searchUsers() {
    if (!searchUser.trim()) return
    setSearching(true)
    try {
      const res = await api.get<{ users: { id: number; username: string; email: string }[] }>(
        `/admin/users?search=${encodeURIComponent(searchUser.trim())}`
      )
      setUserResults(res.users)
    } finally {
      setSearching(false)
    }
  }

  function selectUser(u: { id: number; username: string; email: string }) {
    setSelectedUserId(u.id)
    setSelectedUsername(u.username)
    setUserResults([])
    setSearchUser(u.username)
  }

  async function assign() {
    if (!selectedUserId || !selectedCategoryId) return
    try {
      const res = await api.post<{ assignment: ModeratorAssignment }>('/admin/moderators', {
        userId: selectedUserId,
        categoryId: selectedCategoryId,
      })
      setAssignments((prev) => [...prev, res.assignment])
      setAssigning(false)
      setSearchUser(''); setSelectedUserId(null); setSelectedUsername(''); setSelectedCategoryId('')
      show('版主已分配', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '分配失败', 'error')
    }
  }

  async function remove(id: number) {
    try {
      await api.delete(`/admin/moderators/${id}`)
      setAssignments((prev) => prev.filter((a) => a.id !== id))
      show('已移除版主权限', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '移除失败', 'error')
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700 }}>版主管理</h2>
        <button className="btn-primary btn-sm" onClick={() => setAssigning((v) => !v)}>
          {assigning ? '取消' : '+ 分配版主'}
        </button>
      </div>

      {assigning && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3 style={{ marginBottom: 14, fontSize: 15 }}>分配版主</h3>
          <div className="form-group">
            <label>搜索用户</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={searchUser}
                onChange={(e) => { setSearchUser(e.target.value); setSelectedUserId(null) }}
                placeholder="输入用户名或邮箱..."
                onKeyDown={(e) => e.key === 'Enter' && searchUsers()}
              />
              <button className="btn-ghost btn-sm" onClick={searchUsers} disabled={searching}>搜索</button>
            </div>
            {userResults.length > 0 && (
              <div style={{ border: '1px solid var(--border)', borderRadius: 6, marginTop: 4, background: 'var(--surface1)' }}>
                {userResults.map((u) => (
                  <div
                    key={u.id}
                    onClick={() => selectUser(u)}
                    style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid var(--border)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface2)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = '')}
                  >
                    <span style={{ fontWeight: 600 }}>{u.username}</span>
                    <span style={{ color: 'var(--text2)', marginLeft: 8, fontSize: 12 }}>{u.email}</span>
                  </div>
                ))}
              </div>
            )}
            {selectedUserId && (
              <div style={{ marginTop: 6, color: 'var(--accent)', fontSize: 13 }}>已选择：{selectedUsername}</div>
            )}
          </div>
          <div className="form-group">
            <label>选择板块</label>
            <select value={selectedCategoryId} onChange={(e) => setSelectedCategoryId(Number(e.target.value) || '')}>
              <option value="">-- 请选择板块 --</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-primary btn-sm" onClick={assign} disabled={!selectedUserId || !selectedCategoryId}>分配</button>
            <button className="btn-ghost btn-sm" onClick={() => setAssigning(false)}>取消</button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="spinner">加载中...</div>
      ) : assignments.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text2)' }}>暂无版主分配</div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table>
            <thead>
              <tr>
                <th>版主</th>
                <th>负责板块</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((a) => (
                <tr key={a.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{a.username}</div>
                    <div style={{ fontSize: 12, color: 'var(--text2)' }}>{a.email}</div>
                  </td>
                  <td>
                    <span style={{ background: 'var(--surface2)', padding: '2px 8px', borderRadius: 4, fontSize: 13 }}>
                      {a.categoryName}
                    </span>
                  </td>
                  <td>
                    <button className="btn-danger btn-sm" onClick={() => remove(a.id)}>移除</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
