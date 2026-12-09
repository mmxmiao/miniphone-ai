import {
  Check,
  Copy,
  History,
  Pencil,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { previewText } from '@/lib/chat/text'
import { cn } from '@/lib/utils'
import type { ChatMessage } from '@/types/chat'

type MessageActionSheetProps = {
  message: ChatMessage | null
  initialMode?: 'menu' | 'edit'
  /** 该消息后面还有多少条消息（用于提示回溯/重生成影响范围） */
  trailingCount: number
  generating: boolean
  onClose: () => void
  onRegenerate: (messageId: string) => void
  onEdit: (
    messageId: string,
    content: string,
    options?: { regenerate?: boolean },
  ) => void
  onDelete: (messageId: string) => void
  onRewind: (messageId: string) => void
}

export function MessageActionSheet({
  message,
  initialMode = 'menu',
  trailingCount,
  generating,
  onClose,
  onRegenerate,
  onEdit,
  onDelete,
  onRewind,
}: MessageActionSheetProps) {
  if (!message) return null
  return (
    <MessageActionSheetBody
      key={`${message.id}:${initialMode}`}
      message={message}
      initialMode={initialMode}
      trailingCount={trailingCount}
      generating={generating}
      onClose={onClose}
      onRegenerate={onRegenerate}
      onEdit={onEdit}
      onDelete={onDelete}
      onRewind={onRewind}
    />
  )
}

function MessageActionSheetBody({
  message,
  initialMode,
  trailingCount,
  generating,
  onClose,
  onRegenerate,
  onEdit,
  onDelete,
  onRewind,
}: Omit<MessageActionSheetProps, 'message' | 'initialMode'> & {
  message: ChatMessage
  initialMode: 'menu' | 'edit'
}) {
  const [mode, setMode] = useState<'menu' | 'edit'>(initialMode)
  const [draftText, setDraftText] = useState(message.content)
  const [copied, setCopied] = useState(false)
  const [confirmKind, setConfirmKind] = useState<'delete' | 'rewind' | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const backdropDownRef = useRef(false)

  useEffect(() => {
    window.getSelection()?.removeAllRanges()
    const raf = requestAnimationFrame(() => {
      window.getSelection()?.removeAllRanges()
    })
    const el = dialogRef.current
    const onSelectStart = (e: Event) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea')) return
      e.preventDefault()
    }
    el?.addEventListener('selectstart', onSelectStart)
    return () => {
      cancelAnimationFrame(raf)
      el?.removeEventListener('selectstart', onSelectStart)
    }
  }, [])

  useEffect(() => {
    if (mode !== 'edit') return
    const timer = setTimeout(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus({ preventScroll: true })
      const len = el.value.length
      el.setSelectionRange(len, len)
    }, 60)
    return () => clearTimeout(timer)
  }, [mode])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const isUser = message.role === 'user'
  const isAssistant = message.role === 'assistant'
  const canEdit = message.kind === 'text' && message.status !== 'streaming'
  const canRegenerate =
    isAssistant &&
    message.kind !== 'characterDraft' &&
    message.kind !== 'assistantAction' &&
    message.status !== 'streaming'
  const canCopy = message.content.trim().length > 0
  const canRewind = trailingCount > 0 && message.status !== 'streaming'
  const preview = previewText(message).replace(/\s+/g, ' ').slice(0, 60)

  async function handleCopy() {
    if (!message || !message.content.trim()) return
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      setTimeout(() => onClose(), 360)
    } catch {
      onClose()
    }
  }

  function handleSaveEdit(regenerate = false) {
    if (!message) return
    const trimmed = draftText.trim()
    if (!trimmed) return
    onEdit(message.id, trimmed, { regenerate })
    onClose()
  }

  return (
    <div
      ref={dialogRef}
      className="chat-pressable fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-[2px]"
      onPointerDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && backdropDownRef.current) {
          onClose()
        }
        backdropDownRef.current = false
      }}
      onContextMenu={(e) => {
        const target = e.target as HTMLElement | null
        if (target?.closest('input, textarea')) return
        e.preventDefault()
      }}
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'edit' ? '编辑消息' : '消息操作'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up w-full max-w-lg rounded-t-[26px] border-t border-border/80 bg-background px-5 pt-3 shadow-[0_-8px_32px_rgba(0,0,0,0.12)]"
        style={{ paddingBottom: 'max(1.25rem, var(--safe-bottom))' }}
      >
        {/* 顶部拖拽指示条 */}
        <div className="mx-auto mb-3.5 h-1 w-9 rounded-full bg-border" />

        {mode === 'edit' ? (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15.5px] font-semibold text-foreground">
                编辑消息
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="flex size-8 items-center justify-center rounded-full text-muted-foreground active:bg-secondary"
              >
                <X className="size-4" />
              </button>
            </div>

            <textarea
              ref={textareaRef}
              rows={5}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="w-full resize-none rounded-2xl bg-secondary px-4 py-3 text-[15px] leading-relaxed text-foreground outline-none focus:ring-1 focus:ring-primary/25"
            />

            <div className="flex gap-2.5 pt-0.5">
              <button
                type="button"
                disabled={!draftText.trim() || generating}
                onClick={() => handleSaveEdit(false)}
                className={cn(
                  'h-11 flex-1 rounded-full text-[14px] font-medium transition-transform active:scale-[0.98] disabled:opacity-45',
                  isUser
                    ? 'bg-secondary text-foreground'
                    : 'bg-primary text-primary-foreground',
                )}
              >
                {isUser ? '仅保存修改' : '保存修改'}
              </button>
              {isUser ? (
                <button
                  type="button"
                  disabled={!draftText.trim() || generating}
                  onClick={() => handleSaveEdit(true)}
                  className="h-11 flex-1 rounded-full bg-primary text-[14px] font-medium text-primary-foreground transition-transform active:scale-[0.98] disabled:opacity-45"
                >
                  保存并重新回复
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* 消息摘要 */}
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="min-w-0 truncate text-[12.5px] text-muted-foreground">
                {preview || '选中消息'}
              </p>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground active:bg-secondary"
              >
                <X className="size-4" />
              </button>
            </div>

            {confirmKind === 'rewind' ? (
              <div className="rounded-2xl bg-secondary/75 p-4">
                <p className="text-[14px] leading-relaxed text-foreground">
                  确定回溯到这条消息吗？之后的 {trailingCount} 条对话将被永久删除。
                </p>
                <div className="mt-3.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmKind(null)}
                    className="h-10 flex-1 rounded-full bg-background text-[13.5px] font-medium text-foreground"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRewind(message.id)
                      onClose()
                    }}
                    className="h-10 flex-1 rounded-full bg-destructive text-[13.5px] font-medium text-white"
                  >
                    确认回溯
                  </button>
                </div>
              </div>
            ) : confirmKind === 'delete' ? (
              <div className="rounded-2xl bg-destructive/[0.06] p-4">
                <p className="text-[14px] leading-relaxed text-destructive">
                  确定删除这条消息吗？删除后无法恢复。
                </p>
                <div className="mt-3.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmKind(null)}
                    className="h-10 flex-1 rounded-full bg-background text-[13.5px] font-medium text-foreground"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(message.id)
                      onClose()
                    }}
                    className="h-10 flex-1 rounded-full bg-destructive text-[13.5px] font-medium text-white"
                  >
                    确认删除
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl bg-secondary/65">
                {canRegenerate ? (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => {
                      onRegenerate(message.id)
                      onClose()
                    }}
                    className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors active:bg-secondary disabled:opacity-45"
                  >
                    <RotateCw className="size-[17px] shrink-0 text-foreground/80 stroke-[1.9]" />
                    <div className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-medium text-foreground">
                        重生成回复
                      </span>
                      <span className="mt-0.5 block text-[12px] text-muted-foreground">
                        {trailingCount > 0
                          ? `将从此处重新生成，并移除后续 ${trailingCount} 条消息`
                          : '保留前文，让 TA 换一种说法重新回复'}
                      </span>
                    </div>
                  </button>
                ) : null}

                {canEdit ? (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setMode('edit')}
                    className={cn(
                      'flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors active:bg-secondary disabled:opacity-45',
                      canRegenerate && 'border-t border-border/80',
                    )}
                  >
                    <Pencil className="size-[17px] shrink-0 text-foreground/80 stroke-[1.9]" />
                    <div className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-medium text-foreground">
                        编辑内容
                      </span>
                      <span className="mt-0.5 block text-[12px] text-muted-foreground">
                        {isUser
                          ? '修改这句话，可选择让 TA 重新回复'
                          : '微调 TA 的台词或细节，防止剧情跑偏'}
                      </span>
                    </div>
                  </button>
                ) : null}

                {canCopy ? (
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className={cn(
                      'flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors active:bg-secondary',
                      (canRegenerate || canEdit) && 'border-t border-border/80',
                    )}
                  >
                    {copied ? (
                      <Check className="size-[17px] shrink-0 text-emerald-600 stroke-[2.2]" />
                    ) : (
                      <Copy className="size-[17px] shrink-0 text-foreground/80 stroke-[1.9]" />
                    )}
                    <span className="text-[14.5px] font-medium text-foreground">
                      {copied ? '已复制' : '复制全文'}
                    </span>
                  </button>
                ) : null}

                {canRewind ? (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setConfirmKind('rewind')}
                    className="flex w-full items-center gap-3.5 border-t border-border/80 px-4 py-3.5 text-left transition-colors active:bg-secondary disabled:opacity-45"
                  >
                    <History className="size-[17px] shrink-0 text-foreground/80 stroke-[1.9]" />
                    <div className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-medium text-foreground">
                        回溯到此处
                      </span>
                      <span className="mt-0.5 block text-[12px] text-muted-foreground">
                        保留这条消息，删除后面的 {trailingCount} 条对话
                      </span>
                    </div>
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={generating}
                  onClick={() => setConfirmKind('delete')}
                  className="flex w-full items-center gap-3.5 border-t border-border/80 px-4 py-3.5 text-left transition-colors active:bg-destructive/10 disabled:opacity-45"
                >
                  <Trash2 className="size-[17px] shrink-0 text-destructive stroke-[1.9]" />
                  <span className="text-[14.5px] font-medium text-destructive">
                    删除此条消息
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
