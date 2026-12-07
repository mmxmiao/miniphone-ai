import { ArrowUp, ImagePlus } from 'lucide-react'
import { useRef, useState } from 'react'

import { saveImageBlob } from '@/lib/db'
import { cn } from '@/lib/utils'

type ChatComposerProps = {
  onSend: (payload: { content?: string; imageId?: string }) => void
  disabled?: boolean
}

export function ChatComposer({ onSend, disabled }: ChatComposerProps) {
  const [text, setText] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const canSend = text.trim().length > 0 && !disabled

  function handleSend() {
    if (!canSend) return
    onSend({ content: text })
    setText('')
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    const record = await saveImageBlob(file, { name: file.name })
    onSend({ imageId: record.id })
  }

  return (
    <div
      className="shrink-0 border-t border-border/70 bg-background/95 px-4 pt-2.5 backdrop-blur-2xl"
      style={{ paddingBottom: 'max(0.75rem, var(--safe-bottom))' }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="flex items-end gap-2">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled}
          aria-label="发送图片"
          className="mb-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-95 disabled:opacity-40"
        >
          <ImagePlus className="size-[20px] stroke-[1.75]" />
        </button>

        <div className="flex min-h-[44px] flex-1 items-end rounded-[24px] bg-secondary px-4 py-1.5 transition-shadow focus-within:ring-1 focus-within:ring-primary/25">
          <textarea
            rows={1}
            value={text}
            placeholder="发消息…"
            disabled={disabled}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            className="max-h-28 min-h-[30px] w-full resize-none bg-transparent py-1 text-[15px] leading-snug text-foreground outline-none placeholder:text-muted-foreground/80"
          />
        </div>

        <button
          type="button"
          disabled={!canSend}
          onClick={handleSend}
          aria-label="发送"
          className={cn(
            'mb-1 flex size-9 shrink-0 items-center justify-center rounded-full transition-all duration-200 active:scale-95',
            canSend
              ? 'bg-primary text-primary-foreground'
              : 'bg-secondary text-muted-foreground/60',
          )}
        >
          <ArrowUp className="size-[18px] stroke-[2.25]" />
        </button>
      </div>
    </div>
  )
}