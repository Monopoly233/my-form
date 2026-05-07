import { useEffect } from 'react'

type Props = { src: string; onClose: () => void }

export function Lightbox({ src, onClose }: Props) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="lightbox" onClick={onClose}>
      <img src={src} alt="大图" onClick={(e) => e.stopPropagation()} />
    </div>
  )
}
