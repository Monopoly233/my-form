type Props = { page: number; totalPages: number; onChange: (p: number) => void }

export function Pagination({ page, totalPages, onChange }: Props) {
  if (totalPages <= 1) return null
  const pages = Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
    if (totalPages <= 7) return i + 1
    if (page <= 4) return i + 1
    if (page >= totalPages - 3) return totalPages - 6 + i
    return page - 3 + i
  })
  return (
    <div className="pagination">
      <button onClick={() => onChange(page - 1)} disabled={page === 1}>‹</button>
      {pages.map((p) => (
        <button key={p} onClick={() => onChange(p)} className={p === page ? 'active' : ''}>{p}</button>
      ))}
      <button onClick={() => onChange(page + 1)} disabled={page === totalPages}>›</button>
    </div>
  )
}
