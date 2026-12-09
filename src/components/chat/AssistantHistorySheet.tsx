import { Check, History, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { cn, formatAssistantSessionTitle } from '@/lib/utils'
import type { Conversation } from '@/types/chat'

type AssistantHistorySheetProps = {
  open: boolean
  sessions: Conversation[]
  currentConversationId: string
  onClose: () => void
  onSelect: (conversationId: string) => void
  onNewSession: () => void
  onDelete: (conversationId: string) => void
}

export function AssistantHistorySheet({
  open,
  sessions,
  currentConversationId,
  onClose,
  onSelect,
  onNewSession,
  onDelete,
}: AssistantHistorySheetProps) {
  if (!open) return null
  return (
    <AssistantHistorySheetBody
      sessions={sessions}
      currentConversationId={currentConversationId}
      onClose={onClose}
      onSelect={onSelect}
      onNewSession={onNewSession}
      onDelete={onDelete}
    />
  )
}

function AssistantHistorySheetBody({
  sessions,
  currentConversationId,
  onClose,
  onSelect,
  onNewSession,
  onDelete,
}: Omit<AssistantHistorySheetProps, 'open'>) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const backdropDownRef = useRef(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const visibleSessions = useMemo(
    () =>
      [...sessions]
        .filter((s) => s.id === currentConversationId || !s.isDraft)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [sessions, currentConversationId],
  )

  return (
    <div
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
      onContextMenu={(e) => e.preventDefault()}
      role="dialog"
      aria-modal="true"
      aria-label="小助手历史对话"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up flex max-h-[76vh] w-full max-w-lg flex-col rounded-t-[26px] border-t border-border/80 bg-background px-5 pt-3 shadow-[0_-8px_32px_rgba(0,0,0,0.12)]"
        style={{ paddingBottom: 'max(1.25rem, var(--safe-bottom))' }}
      >
        {/* 顶部拖拽指示条 */}
        <div className="mx-auto mb-3.5 h-1 w-9 shrink-0 rounded-full bg-border" />

        {/* 标题与新建按钮 */}
        <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="size-[17px] text-foreground/80 stroke-[1.9]" />
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-foreground">
              历史对话
            </h2>
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground">
              {visibleSessions.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onNewSession}
              className="flex h-8 items-center gap-1 rounded-full bg-primary px-3 text-[12.5px] font-medium text-primary-foreground transition-transform active:scale-95"
            >
              <Plus className="size-3.5 stroke-[2.2]" />
              新对话
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors active:bg-secondary"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* 历史会话列表 */}
        <div className="no-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto pb-1">
          {visibleSessions.map((session) => {
            const isCurrent = session.id === currentConversationId
            const isConfirming = confirmDeleteId === session.id
            const title =
              session.title ??
              formatAssistantSessionTitle(session.createdAt ?? session.updatedAt)
            const preview = session.isDraft
              ? '新对话 · 还未发送消息'
              : session.lastMessage || '暂无消息'

            return (
              <div
                key={session.id}
                className={cn(
                  'rounded-2xl border transition-colors',
                  isCurrent
                    ? 'border-[var(--match-ring)]/75 bg-badge-soft/55'
                    : 'border-border/75 bg-secondary/55',
                )}
              >
                {isConfirming ? (
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <p className="min-w-0 truncate text-[13.5px] font-medium text-destructive">
                      删除「{title}」？
                    </p>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 rounded-full bg-background px-3 text-[12.5px] font-medium text-foreground active:scale-95"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null)
                          onDelete(session.id)
                        }}
                        className="h-8 rounded-full bg-destructive px-3 text-[12.5px] font-medium text-white active:scale-95"
                      >
                        删除
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pr-2">
                    <button
                      type="button"
                      onClick={() => onSelect(session.id)}
                      className="min-w-0 flex-1 px-4 py-3 text-left transition-opacity active:opacity-75"
                    >
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-foreground">
                          {title}
                        </span>
                        {isCurrent ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium text-badge-soft-fg">
                            <Check className="size-3 stroke-[2.4]" />
                            当前
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 truncate text-[12.5px] text-muted-foreground">
                        {preview}
                      </p>
                    </button>

                    {!session.isDraft || visibleSessions.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(session.id)}
                        aria-label={`删除${title}`}
                        className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:bg-background/80 hover:text-destructive active:scale-95"
                      >
                        <Trash2 className="size-4 stroke-[1.8]" />
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <p className="mt-2.5 shrink-0 text-center text-[11.5px] text-muted-foreground/75">
          每次进入小助手都会自动开启新对话，过往对话可在此随时回看
        </p>
      </div>
    </div>
  )
}
