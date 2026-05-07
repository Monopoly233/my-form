import { useState, useRef, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../store/auth'
import { Avatar } from './Avatar'

export function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const dropRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    if (search.trim().length >= 2) {
      navigate(`/search?q=${encodeURIComponent(search.trim())}`)
      setSearch('')
    }
  }

  return (
    <nav className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="navbar-brand" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40" width="72" height="30" style={{ flexShrink: 0 }}>
            <rect width="96" height="40" rx="8" fill="#1A7A4A"/>
            <text
              x="48" y="29"
              fontFamily="'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif"
              fontSize="24"
              fontWeight="700"
              fill="white"
              textAnchor="middle"
            >图登</text>
          </svg>
        </Link>

        <form className="navbar-search" onSubmit={handleSearch} style={{ flex: 1, maxWidth: 480 }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <span className="navbar-search-icon">🔍</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索帖子..."
              style={{ paddingLeft: 36 }}
            />
          </div>
        </form>

        <div className="navbar-actions">
          {user ? (
            <>
              <Link
                to="/notifications"
                title="通知"
                style={{ display: 'flex', alignItems: 'center', padding: '4px 8px', borderRadius: 4, color: 'var(--text2)', fontSize: 20 }}
              >
                🔔
              </Link>
              <div className="dropdown" ref={dropRef}>
                <button
                  onClick={() => setOpen((o) => !o)}
                  style={{ background: 'transparent', padding: 0, border: 'none', display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Avatar username={user.username} avatarUrl={user.avatarUrl} />
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{user.displayName || user.username}</span>
                  <span style={{ fontSize: 10, color: 'var(--text2)' }}>▼</span>
                </button>
                {open && (
                  <div className="dropdown-menu">
                    <Link to="/profile" className="dropdown-item" onClick={() => setOpen(false)}>
                      👤 个人资料
                    </Link>
                    {user.role === 'superadmin' && (
                      <Link to="/admin" className="dropdown-item" onClick={() => setOpen(false)}>
                        ⚙️ 管理后台
                      </Link>
                    )}
                    <div className="dropdown-divider" />
                    <button className="dropdown-item danger" onClick={() => { logout(); setOpen(false) }}>
                      🚪 退出登录
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link to="/login">
                <button className="btn-outline-orange btn-sm">登录</button>
              </Link>
              <Link to="/register">
                <button className="btn-primary btn-sm">注册</button>
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}
