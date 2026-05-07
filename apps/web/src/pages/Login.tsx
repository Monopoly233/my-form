import { useState, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'
import { useAuth } from '../store/auth'

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string

export function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState('')
  const turnstileRef = useRef<TurnstileInstance>(undefined)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!turnstileToken) { setError('请完成人机验证'); return }
    setError('')
    setLoading(true)
    try {
      await login(email, password, turnstileToken)
      navigate('/')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '登录失败')
      turnstileRef.current?.reset()
      setTurnstileToken('')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="card auth-card">
        <h1>欢迎回来</h1>
        <p className="subtitle">登录你的账号</p>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>邮箱</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" required />
          </div>
          <div className="form-group">
            <label>密码</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
          </div>
          <div style={{ margin: '12px 0' }}>
            <Turnstile
              ref={turnstileRef}
              siteKey={SITE_KEY}
              onSuccess={setTurnstileToken}
              onExpire={() => setTurnstileToken('')}
              onError={() => { setTurnstileToken(''); setError('人机验证加载失败，请刷新页面') }}
              options={{ theme: 'auto', language: 'zh-cn' }}
            />
          </div>
          {error && <p className="error-msg">{error}</p>}
          <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: 8 }} disabled={loading || !turnstileToken}>
            {loading ? '登录中...' : '登录'}
          </button>
        </form>
        <p className="auth-footer">还没有账号？<Link to="/register">立即注册</Link></p>
      </div>
    </div>
  )
}
