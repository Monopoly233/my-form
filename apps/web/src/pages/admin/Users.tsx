import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useToast } from '../../store/toast'
import { timeAgo } from '../../lib/time'

type AdminUser = {
  id: number; email: string; username: string; role: string
  is_banned: number; created_at: string; thread_count: number; post_count: number
}


export function AdminUsers() {
  const { show } = useToast()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    api.get<{ users: AdminUser[] }>(`/admin/users${query ? `?search=${encodeURIComponent(query)}` : ''}`)
      .then((r) => setUsers(r.users))
      .finally(() => setLoading(false))
  }, [query])

  async function ban(id: number, banned: boolean) {
    try {
      await api.patch(`/admin/users/${id}/ban`, { banned })
      setUsers((prev) => prev.map((u) => u.id === id ? { ...u, is_banned: banned ? 1 : 0 } : u))
      show(banned ? '已封禁用户' : '已解封用户', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '操作失败', 'error')
    }
  }

  async function setRole(id: number, role: string) {
    try {
      await api.patch(`/admin/users/${id}/role`, { role })
      setUsers((prev) => prev.map((u) => u.id === id ? { ...u, role } : u))
      show('角色已更新', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '操作失败', 'error')
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜索用户名或邮箱..." style={{ maxWidth: 280 }} />
        <button className="btn-primary btn-sm" onClick={() => setQuery(search)}>搜索</button>
        {query && <button className="btn-ghost btn-sm" onClick={() => { setQuery(''); setSearch('') }}>清除</button>}
      </div>

      {loading ? (
        <div className="spinner">加载中...</div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table>
            <thead>
              <tr>
                <th>用户</th>
                <th>角色</th>
                <th>帖子数</th>
                <th>注册时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{u.username}</div>
                    <div style={{ fontSize: 12, color: 'var(--text2)' }}>{u.email}</div>
                    {!!u.is_banned && <span style={{ color: 'var(--danger)', fontSize: 11 }}>已封禁</span>}
                  </td>
                  <td>
                    <select
                      value={u.role}
                      onChange={(e) => setRole(u.id, e.target.value)}
                      style={{ width: 'auto', padding: '3px 6px' }}
                    >
                      <option value="user">普通用户</option>
                      <option value="moderator">板块版主</option>
                      <option value="superadmin">超级管理员</option>
                    </select>
                  </td>
                  <td>{u.thread_count} 主题 / {u.post_count} 回复</td>
                  <td style={{ color: 'var(--text2)' }}>{timeAgo(u.created_at)}</td>
                  <td>
                    {u.role !== 'superadmin' && (
                      <button
                        className={u.is_banned ? 'btn-ghost btn-sm' : 'btn-danger btn-sm'}
                        onClick={() => ban(u.id, !u.is_banned)}
                      >
                        {u.is_banned ? '解封' : '封禁'}
                      </button>
                    )}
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
