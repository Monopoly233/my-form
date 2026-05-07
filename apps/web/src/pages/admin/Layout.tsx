import { Link, useLocation, Outlet, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import { useAuth } from '../../store/auth'

export function AdminLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (user && user.role !== 'superadmin') navigate('/')
  }, [user])

  if (!user || user.role !== 'superadmin') return null

  const links = [
    { to: '/admin', label: '📊 数据统计' },
    { to: '/admin/users', label: '👥 用户管理' },
    { to: '/admin/categories', label: '🗂 板块管理' },
    { to: '/admin/moderators', label: '🛡 版主管理' },
  ]

  return (
    <div>
      <div className="page-header"><h1>管理后台</h1></div>
      <div className="admin-layout">
        <aside className="admin-sidebar">
          <nav className="admin-nav">
            {links.map((l) => (
              <Link key={l.to} to={l.to} className={location.pathname === l.to ? 'active' : ''}>{l.label}</Link>
            ))}
          </nav>
        </aside>
        <main><Outlet /></main>
      </div>
    </div>
  )
}
