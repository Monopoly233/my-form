import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../store/auth'
import { useToast } from '../store/toast'
import { Avatar } from '../components/Avatar'
import { AvatarCropper } from '../components/AvatarCropper'
import { api } from '../lib/api'
import type { User } from '@my-forum/shared'

export function Profile() {
  const { user, fetchMe, logout } = useAuth()
  const navigate = useNavigate()
  const { show } = useToast()
  const [username, setUsername] = useState(user?.username ?? '')
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [saving, setSaving] = useState(false)
  const [showCropper, setShowCropper] = useState(false)
  const [uploading, setUploading] = useState(false)

  if (!user) { navigate('/login'); return null }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    const body: Record<string, string> = {}
    if (username !== user!.username) body.username = username
    if (displayName !== (user!.displayName ?? '')) body.displayName = displayName
    if (newPw) { body.currentPassword = currentPw; body.newPassword = newPw }
    if (!Object.keys(body).length) { show('没有需要更新的内容', 'error'); return }
    setSaving(true)
    try {
      await api.patch<{ user: User }>('/users/me', body)
      await fetchMe()
      show('资料更新成功！', 'success')
      setCurrentPw(''); setNewPw('')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '更新失败', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleCropConfirm(file: File) {
    setShowCropper(false)
    setUploading(true)
    const form = new FormData()
    form.append('avatar', file)
    try {
      await api.postForm('/users/me/avatar', form)
      await fetchMe()
      show('头像更新成功！', 'success')
    } catch (e: unknown) {
      show(e instanceof Error ? e.message : '上传失败', 'error')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div style={{ maxWidth: 500, margin: '0 auto' }}>
      <div className="page-header"><h1>个人资料</h1></div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginBottom: 14 }}>头像</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Avatar username={user.username} avatarUrl={user.avatarUrl} size={72} />
          <div>
            <button
              className="btn-primary btn-sm"
              onClick={() => setShowCropper(true)}
              disabled={uploading}
            >
              {uploading ? '上传中...' : '更换头像'}
            </button>
            <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 6 }}>
              支持 JPG / PNG / WebP / GIF，自动裁剪并压缩至 2 MB
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 14 }}>账号信息</h3>
        <form onSubmit={saveProfile}>
          <div className="form-group">
            <label>邮箱</label>
            <input value={user.email} disabled style={{ opacity: 0.6 }} />
          </div>
          <div className="form-group">
            <label>用户名（仅限英文/数字/下划线，3–20位）</label>
            <input value={username} onChange={(e) => setUsername(e.target.value)} />
          </div>
          <div className="form-group">
            <label>显示名称（支持中文，最多 20 字符，留空则显示用户名）</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={20}
              placeholder="例如：小明 123"
            />
            <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 4 }}>{displayName.length} / 20</div>
          </div>
          <div className="form-group">
            <label>当前密码（修改密码时需要）</label>
            <input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} placeholder="留空则不修改密码" />
          </div>
          <div className="form-group">
            <label>新密码</label>
            <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="至少 8 位" />
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? '保存中...' : '保存修改'}</button>
            <button type="button" className="btn-danger btn-sm" onClick={() => { logout(); navigate('/') }}>退出登录</button>
          </div>
        </form>
      </div>

      {showCropper && (
        <AvatarCropper
          onConfirm={handleCropConfirm}
          onCancel={() => setShowCropper(false)}
        />
      )}
    </div>
  )
}
