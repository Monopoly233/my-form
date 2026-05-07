import { useState, useRef, useCallback } from 'react'
import ReactCrop, { centerCrop, makeAspectCrop, type Crop, type PixelCrop } from 'react-image-crop'
import 'react-image-crop/dist/ReactCrop.css'

const MAX_BYTES = 2 * 1024 * 1024 // 2 MB
const OUTPUT_SIZE = 512 // max px per side

async function cropAndCompress(imgEl: HTMLImageElement, crop: PixelCrop): Promise<File> {
  const canvas = document.createElement('canvas')
  const scaleX = imgEl.naturalWidth / imgEl.width
  const scaleY = imgEl.naturalHeight / imgEl.height

  const srcW = crop.width * scaleX
  const srcH = crop.height * scaleY
  const outSize = Math.min(OUTPUT_SIZE, Math.max(srcW, srcH))

  canvas.width = outSize
  canvas.height = outSize

  const ctx = canvas.getContext('2d')!
  ctx.drawImage(
    imgEl,
    crop.x * scaleX,
    crop.y * scaleY,
    srcW,
    srcH,
    0,
    0,
    outSize,
    outSize,
  )

  // Try JPEG at decreasing quality until under MAX_BYTES
  for (const quality of [0.9, 0.8, 0.7, 0.55, 0.4]) {
    const blob = await new Promise<Blob>((res) =>
      canvas.toBlob((b) => res(b!), 'image/jpeg', quality),
    )
    if (blob.size <= MAX_BYTES) {
      return new File([blob], 'avatar.jpg', { type: 'image/jpeg' })
    }
  }
  // Last resort — lowest quality
  const blob = await new Promise<Blob>((res) =>
    canvas.toBlob((b) => res(b!), 'image/jpeg', 0.3),
  )
  return new File([blob], 'avatar.jpg', { type: 'image/jpeg' })
}

function centerSquareCrop(width: number, height: number): Crop {
  return centerCrop(
    makeAspectCrop({ unit: '%', width: 90 }, 1, width, height),
    width,
    height,
  )
}

type Props = {
  onConfirm: (file: File) => void
  onCancel: () => void
}

export function AvatarCropper({ onConfirm, onCancel }: Props) {
  const [src, setSrc] = useState<string | null>(null)
  const [crop, setCrop] = useState<Crop>()
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>()
  const [processing, setProcessing] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)

  const onFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setSrc(reader.result as string)
    reader.readAsDataURL(file)
    e.target.value = '' // allow re-selecting same file
  }, [])

  const onImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget
    setCrop(centerSquareCrop(width, height))
  }, [])

  async function handleConfirm() {
    if (!imgRef.current || !completedCrop) return
    setProcessing(true)
    try {
      const file = await cropAndCompress(imgRef.current, completedCrop)
      onConfirm(file)
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: 16,
    }}>
      <div style={{
        background: 'var(--bg2)', borderRadius: 'var(--radius)',
        padding: 20, maxWidth: 520, width: '100%',
      }}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 14 }}>裁剪头像</div>

        {!src ? (
          <div style={{
            border: '2px dashed var(--border)', borderRadius: 'var(--radius)',
            padding: 40, textAlign: 'center', color: 'var(--text2)', cursor: 'pointer',
          }}
            onClick={() => document.getElementById('avatar-file-input')?.click()}
          >
            <div style={{ fontSize: 36, marginBottom: 8 }}>📷</div>
            <div>点击选择图片</div>
            <div style={{ fontSize: 12, marginTop: 4 }}>支持 JPG / PNG / WebP / GIF</div>
            <input
              id="avatar-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={onFileChange}
              style={{ display: 'none' }}
            />
          </div>
        ) : (
          <>
            <div style={{ maxHeight: '60vh', overflow: 'auto', marginBottom: 14 }}>
              <ReactCrop
                crop={crop}
                onChange={(c) => setCrop(c)}
                onComplete={(c) => setCompletedCrop(c)}
                aspect={1}
                circularCrop
                minWidth={40}
                minHeight={40}
              >
                <img
                  ref={imgRef}
                  src={src}
                  onLoad={onImageLoad}
                  style={{ maxWidth: '100%', display: 'block' }}
                  alt="crop preview"
                />
              </ReactCrop>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 12 }}>
              拖动边框调整裁剪区域，自动压缩至 2 MB 以内
            </div>
          </>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn-ghost btn-sm" onClick={onCancel}>取消</button>
          {src && (
            <>
              <button
                className="btn-ghost btn-sm"
                onClick={() => { setSrc(null); setCrop(undefined); setCompletedCrop(undefined) }}
              >
                重新选择
              </button>
              <button
                className="btn-primary btn-sm"
                onClick={handleConfirm}
                disabled={!completedCrop || processing}
              >
                {processing ? '处理中...' : '确认上传'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
