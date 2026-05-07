import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import Image from '@tiptap/extension-image'
import { useRef } from 'react'
import { api } from '../lib/api'

type Props = {
  content?: string
  placeholder?: string
  onChange: (html: string) => void
}

export function Editor({ content = '', placeholder = '写点什么...', onChange }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  // Ref so the paste handler (defined inside useEditor) can call upload after editor is ready
  const uploadRef = useRef<((file: File) => void) | null>(null)

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder }),
      Image.configure({ inline: false, allowBase64: false }),
    ],
    content,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    editorProps: {
      handlePaste(_view, event) {
        const items = event.clipboardData?.items
        if (!items) return false
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile()
            if (file && uploadRef.current) {
              event.preventDefault()
              uploadRef.current(file)
              return true
            }
          }
        }
        return false
      },
    },
  })

  // Keep uploadRef current so the paste handler can always call the latest version
  uploadRef.current = async (file: File) => {
    if (!editor) return
    const form = new FormData()
    form.append('image', file)
    try {
      const res = await api.postForm<{ url: string }>('/upload/image', form)
      editor.chain().focus().setImage({ src: res.url, alt: file.name }).run()
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : '上传失败')
    }
  }

  if (!editor) return null

  async function handleImageUpload(file: File) {
    uploadRef.current?.(file)
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) handleImageUpload(file)
    e.target.value = ''
  }

  function onDrop(e: React.DragEvent) {
    const file = e.dataTransfer.files?.[0]
    if (file && file.type.startsWith('image/')) {
      e.preventDefault()
      handleImageUpload(file)
    }
  }

  const btn = (label: string, action: () => void, active?: boolean, title?: string) => (
    <button type="button" onClick={action} className={active ? 'is-active' : ''} title={title ?? label}>
      {label}
    </button>
  )

  return (
    <div className="tiptap-wrapper">
      <div className="tiptap-toolbar">
        {btn('B', () => editor.chain().focus().toggleBold().run(), editor.isActive('bold'), '加粗')}
        {btn('I', () => editor.chain().focus().toggleItalic().run(), editor.isActive('italic'), '斜体')}
        {btn('S̶', () => editor.chain().focus().toggleStrike().run(), editor.isActive('strike'), '删除线')}
        {btn('<>', () => editor.chain().focus().toggleCode().run(), editor.isActive('code'), '行内代码')}
        <span style={{ width: 1, background: 'var(--border)', margin: '0 4px' }} />
        {btn('H1', () => editor.chain().focus().toggleHeading({ level: 1 }).run(), editor.isActive('heading', { level: 1 }))}
        {btn('H2', () => editor.chain().focus().toggleHeading({ level: 2 }).run(), editor.isActive('heading', { level: 2 }))}
        <span style={{ width: 1, background: 'var(--border)', margin: '0 4px' }} />
        {btn('• —', () => editor.chain().focus().toggleBulletList().run(), editor.isActive('bulletList'), '无序列表')}
        {btn('1.', () => editor.chain().focus().toggleOrderedList().run(), editor.isActive('orderedList'), '有序列表')}
        {btn('❝', () => editor.chain().focus().toggleBlockquote().run(), editor.isActive('blockquote'), '引用')}
        {btn('```', () => editor.chain().focus().toggleCodeBlock().run(), editor.isActive('codeBlock'), '代码块')}
        <span style={{ width: 1, background: 'var(--border)', margin: '0 4px' }} />
        <button type="button" title="插入图片" onClick={() => fileRef.current?.click()}>🖼</button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          style={{ display: 'none' }}
          onChange={onFileChange}
        />
        <span style={{ width: 1, background: 'var(--border)', margin: '0 4px' }} />
        {btn('↩', () => editor.chain().focus().undo().run(), false, '撤销')}
        {btn('↪', () => editor.chain().focus().redo().run(), false, '重做')}
      </div>
      <div onDrop={onDrop} onDragOver={(e) => e.preventDefault()}>
        <EditorContent editor={editor} />
      </div>
      <div style={{ padding: '4px 12px 6px', fontSize: 11, color: 'var(--text2)' }}>
        支持粘贴、拖拽或点击 🖼 插入图片（最大 8MB）
      </div>
    </div>
  )
}
