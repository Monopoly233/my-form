import { useEffect, useState } from 'react'
import { api } from '../../lib/api'

type Stats = { users: number; threads: number; posts: number; pendingReports: number }

export function AdminStats() {
  const [stats, setStats] = useState<Stats | null>(null)

  useEffect(() => { api.get<Stats>('/admin/stats').then(setStats) }, [])

  if (!stats) return <div className="spinner">加载中...</div>

  const cards = [
    { label: '用户总数', value: stats.users, icon: '👥' },
    { label: '帖子总数', value: stats.threads, icon: '💬' },
    { label: '回复总数', value: stats.posts, icon: '📝' },
    { label: '待处理举报', value: stats.pendingReports, icon: '⚑' },
  ]

  return (
    <div>
      <h2 style={{ marginBottom: 16 }}>数据概览</h2>
      <div className="stat-grid">
        {cards.map((c) => (
          <div key={c.label} className="card stat-card">
            <div style={{ fontSize: 24, marginBottom: 4 }}>{c.icon}</div>
            <div className="stat-value">{c.value}</div>
            <div className="stat-label">{c.label}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
