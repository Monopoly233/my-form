type Props = { username: string; avatarUrl?: string | null; size?: number }

export function Avatar({ username, avatarUrl, size = 32 }: Props) {
  const style = { width: size, height: size, fontSize: size * 0.4 }
  if (avatarUrl) {
    return <img src={avatarUrl} alt={username} style={{ ...style, borderRadius: '50%', objectFit: 'cover' }} />
  }
  return (
    <div className="avatar" style={style}>
      {username[0]?.toUpperCase()}
    </div>
  )
}
