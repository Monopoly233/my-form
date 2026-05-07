import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useToast } from '../../store/toast'
import type { Category } from '@my-forum/shared'

export function AdminCategories() {
  const { show } = useToast()
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)

  // Create form
  const [newName, setNewName] = useState('')
  const [newSlug, setNewSlug] = useState('')
  const [newDesc, setNewDesc] = useState('')

  // Edit form
  const [editName, setEditName] = useState('')
  const [editDesc, setEditDesc] = useState('')

  useEffect(() => {
    api.get<{ categories: Category[] }>('/admin/categories')
      .then((r) => setCategories(r.categories))
      .finally(() => setLoading(false))
  }, [])

  function autoSlug(name: string) {
    return name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-')
  }

  async function createCategory() {
    if (!newName.trim() || !newSlug.trim()) return
    try {
      const res = await api.post<{ category: Category }>('/admin/categories', {
        name: newName.trim(),
        slug: newSlug.trim(),
        description: newDesc.trim() || undefined,
      })
      setCategories((prev) => [...prev, res.category])
      setNewName(''); setNewSlug(''); setNewDesc('')
      setCreating(false)
      show('板块已创建', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '创建失败', 'error')
    }
  }

  function startEdit(cat: Category) {
    setEditingId(cat.id)
    setEditName(cat.name)
    setEditDesc(cat.description ?? '')
  }

  async function saveEdit(id: number) {
    try {
      const res = await api.patch<{ category: Category }>(`/admin/categories/${id}`, {
        name: editName.trim(),
        description: editDesc.trim() || undefined,
      })
      setCategories((prev) => prev.map((c) => c.id === id ? res.category : c))
      setEditingId(null)
      show('已保存', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '保存失败', 'error')
    }
  }

  async function deleteCategory(id: number, name: string) {
    if (!confirm(`确定要删除板块「${name}」吗？此操作不可撤销。`)) return
    try {
      await api.delete(`/admin/categories/${id}`)
      setCategories((prev) => prev.filter((c) => c.id !== id))
      show('板块已删除', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '删除失败', 'error')
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const next = index + direction
    if (next < 0 || next >= categories.length) return

    // Normalise: assign positions 0,1,2,... then swap the two neighbours
    const normalised = categories.map((c, i) => ({ ...c, sortOrder: i }))
    normalised[index].sortOrder = next
    normalised[next].sortOrder = index

    try {
      const [resA, resB] = await Promise.all([
        api.patch<{ category: Category }>(`/admin/categories/${normalised[index].id}`, { sortOrder: next }),
        api.patch<{ category: Category }>(`/admin/categories/${normalised[next].id}`, { sortOrder: index }),
      ])
      setCategories((prev) => {
        const arr = [...prev]
        arr[index] = resA.category
        arr[next] = resB.category
        // sort by new sortOrder then swap positions in list
        const tmp = arr[index]
        arr[index] = arr[next]
        arr[next] = tmp
        return arr
      })
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '排序失败', 'error')
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700 }}>板块管理</h2>
        <button className="btn-primary btn-sm" onClick={() => setCreating((v) => !v)}>
          {creating ? '取消' : '+ 新建板块'}
        </button>
      </div>

      {/* Create form */}
      {creating && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3 style={{ marginBottom: 14, fontSize: 15 }}>新建板块</h3>
          <div className="form-group">
            <label>板块名称</label>
            <input
              value={newName}
              onChange={(e) => { setNewName(e.target.value); setNewSlug(autoSlug(e.target.value)) }}
              placeholder="例如：技术讨论"
            />
          </div>
          <div className="form-group">
            <label>Slug（URL 标识，英文小写）</label>
            <input
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              placeholder="例如：tech"
            />
          </div>
          <div className="form-group">
            <label>描述（选填）</label>
            <textarea value={newDesc} onChange={(e) => setNewDesc(e.target.value)} rows={2} placeholder="简短描述这个板块..." />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-primary btn-sm" onClick={createCategory}>创建</button>
            <button className="btn-ghost btn-sm" onClick={() => setCreating(false)}>取消</button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="spinner">加载中...</div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table>
            <thead>
              <tr>
                <th style={{ width: 60 }}>排序</th>
                <th>板块</th>
                <th>Slug</th>
                <th>描述</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat, idx) => (
                <tr key={cat.id}>
                  {editingId === cat.id ? (
                    <>
                      <td />
                      <td>
                        <input value={editName} onChange={(e) => setEditName(e.target.value)} style={{ marginBottom: 0 }} />
                      </td>
                      <td style={{ color: 'var(--text2)', fontSize: 12 }}>{cat.slug}</td>
                      <td>
                        <input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} placeholder="描述..." style={{ marginBottom: 0 }} />
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn-primary btn-sm" onClick={() => saveEdit(cat.id)}>保存</button>
                          <button className="btn-ghost btn-sm" onClick={() => setEditingId(null)}>取消</button>
                        </div>
                      </td>
                    </>
                  ) : (
                    <>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <button
                            className="btn-ghost btn-sm"
                            style={{ padding: '1px 6px', opacity: idx === 0 ? 0.3 : 1 }}
                            disabled={idx === 0}
                            onClick={() => move(idx, -1)}
                          >↑</button>
                          <button
                            className="btn-ghost btn-sm"
                            style={{ padding: '1px 6px', opacity: idx === categories.length - 1 ? 0.3 : 1 }}
                            disabled={idx === categories.length - 1}
                            onClick={() => move(idx, 1)}
                          >↓</button>
                        </div>
                      </td>
                      <td style={{ fontWeight: 600 }}>{cat.name}</td>
                      <td style={{ color: 'var(--text2)', fontSize: 12 }}>{cat.slug}</td>
                      <td style={{ color: 'var(--text2)', maxWidth: 240 }}>{cat.description ?? '—'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn-ghost btn-sm" onClick={() => startEdit(cat)}>✏️ 编辑</button>
                          <button className="btn-danger btn-sm" onClick={() => deleteCategory(cat.id, cat.name)}>删除</button>
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
