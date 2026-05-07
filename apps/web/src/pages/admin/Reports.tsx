import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useToast } from '../../store/toast'
import { timeAgo } from '../../lib/time'

type Report = {
  id: number; target_type: string; target_id: number; reason: string
  status: string; created_at: string; reporter_username: string
}

export function AdminReports() {
  const { show } = useToast()
  const [reports, setReports] = useState<Report[]>([])
  const [status, setStatus] = useState<'pending' | 'resolved' | 'dismissed'>('pending')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    api.get<{ reports: Report[] }>(`/reports?status=${status}`)
      .then((r) => setReports(r.reports))
      .finally(() => setLoading(false))
  }, [status])

  const statusLabel: Record<string, string> = { pending: '待处理', resolved: '已解决', dismissed: '已驳回' }

  async function resolve(id: number, newStatus: 'resolved' | 'dismissed') {
    try {
      await api.patch(`/reports/${id}`, { status: newStatus })
      setReports((prev) => prev.filter((r) => r.id !== id))
      show(newStatus === 'resolved' ? '举报已处理' : '举报已驳回', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '操作失败', 'error')
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {(['pending', 'resolved', 'dismissed'] as const).map((s) => (
          <button
            key={s}
            className={status === s ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
            onClick={() => setStatus(s)}
          >
            {statusLabel[s]}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="spinner">加载中...</div>
      ) : reports.length === 0 ? (
        <div className="empty">暂无{statusLabel[status]}的举报</div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table>
            <thead>
              <tr>
                <th>类型</th>
                <th>原因</th>
                <th>举报人</th>
                <th>时间</th>
                {status === 'pending' && <th>操作</th>}
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>
                    <span className="badge">{r.target_type} #{r.target_id}</span>
                  </td>
                  <td style={{ maxWidth: 300 }}>{r.reason}</td>
                  <td>{r.reporter_username}</td>
                  <td style={{ color: 'var(--text2)' }}>{timeAgo(r.created_at)}</td>
                  {status === 'pending' && (
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn-primary btn-sm" onClick={() => resolve(r.id, 'resolved')}>处理</button>
                        <button className="btn-ghost btn-sm" onClick={() => resolve(r.id, 'dismissed')}>驳回</button>
                      </div>
                    </td>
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
