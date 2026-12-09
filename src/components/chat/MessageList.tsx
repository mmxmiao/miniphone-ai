import { Sparkles } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { MessageBubble, type DraftAction } from '@/components/chat/MessageBubble'
import { useAppViewport } from '@/components/shell/AppViewport'
import type { AssistantQuickStarter } from '@/lib/assistant/character'
import { formatDayLabel, isSameDay } from '@/lib/utils'
import type { UserProfile } from '@/lib/user/profile'
import type { CharacterDraft, ChatMessage, Contact } from '@/types/chat'

type MessageListProps = {
  messages: ChatMessage[]
  contact: Contact
  userProfile: UserProfile
  /** 更早之前是否还有历史 */
  hasMore: boolean
  /** 向上翻页，返回新加载的条数 */
  onLoadOlder: () => Promise<number>
  onRetry: (messageId: string) => void
  onDraftAction?: (messageId: string, draft: CharacterDraft, action: DraftAction) => void
  onOpenMessageMenu?: (message: ChatMessage, mode?: 'menu' | 'edit') => void
  freshDraftIds?: Record<string, boolean>
  /** 线上模式是否展开屏幕另一头的微剧情现场 */
  revealBehind?: boolean
  /** 小助手空白新会话快捷引导签 */
  quickStarters?: readonly AssistantQuickStarter[]
  onPickStarter?: (prompt: string) => void
  transparentBackground?: boolean
  /** 底部扩展抽屉是否打开，用于预留底部留白 */
  composerExpanded?: boolean
  /** 轻点消息区域时回调（用于收起底部面板） */
  onDismissComposer?: () => void
}

/** 距离顶部多少像素时开始加载更早的消息 */
const LOAD_OLDER_THRESHOLD = 120

export function MessageList({
  messages,
  contact,
  userProfile,
  hasMore,
  onLoadOlder,
  onRetry,
  onDraftAction,
  onOpenMessageMenu,
  freshDraftIds,
  revealBehind = false,
  quickStarters,
  onPickStarter,
  transparentBackground = false,
  composerExpanded = false,
  onDismissComposer,
}: MessageListProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const preferStickBottomRef = useRef(true)
  const tapStartRef = useRef<{ x: number; y: number } | null>(null)
  const loadingOlderRef = useRef(false)
  /** 触发翻页时记录滚动现场，新消息插入顶部后据此还原视觉位置 */
  const restoreRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null)
  const lastSeenRef = useRef<{ firstId?: string; lastId?: string }>({})
  const [loadingOlder, setLoadingOlder] = useState(false)
  const viewport = useAppViewport()

  const isNearBottom = useCallback((threshold = 56) => {
    const list = listRef.current
    if (!list) return true
    return list.scrollHeight - list.clientHeight - list.scrollTop <= threshold
  }, [])

  const scrollToEnd = useCallback(() => {
    const list = listRef.current
    if (!list) return
    const target = Math.max(0, list.scrollHeight - list.clientHeight)
    if (Math.abs(list.scrollTop - target) > 2) {
      list.scrollTop = target
    }
  }, [])

  const preserveScrollFromBottom = useCallback(() => {
    const list = listRef.current
    if (!list) return
    const fromBottom = list.scrollHeight - list.clientHeight - list.scrollTop
    list.scrollTop = Math.max(
      0,
      list.scrollHeight - list.clientHeight - fromBottom,
    )
  }, [])

  const adjustListScroll = useCallback(() => {
    if (preferStickBottomRef.current || isNearBottom()) {
      scrollToEnd()
      preferStickBottomRef.current = true
    } else {
      preserveScrollFromBottom()
    }
  }, [isNearBottom, preserveScrollFromBottom, scrollToEnd])

  // 消息变化后的滚动策略：首次进入 / 自己刚发送 / 本就在底部 → 贴底；向上翻页 → 还原视觉位置
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return

    const first = messages[0]
    const last = messages[messages.length - 1]
    const seen = lastSeenRef.current
    const initial = seen.lastId === undefined && seen.firstId === undefined
    const prepended =
      !initial && first?.id !== seen.firstId && last?.id === seen.lastId
    const appendedByUser =
      !initial && last?.id !== seen.lastId && last?.role === 'user'

    if (prepended && restoreRef.current) {
      const { scrollHeight, scrollTop } = restoreRef.current
      list.scrollTop = scrollTop + (list.scrollHeight - scrollHeight)
      restoreRef.current = null
    } else if (initial || appendedByUser || preferStickBottomRef.current) {
      scrollToEnd()
      preferStickBottomRef.current = true
    }

    lastSeenRef.current = { firstId: first?.id, lastId: last?.id }
  }, [messages, scrollToEnd])

  // 图片加载等造成内容高度变化时，保持贴底
  useEffect(() => {
    const content = contentRef.current
    if (!content || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (preferStickBottomRef.current) scrollToEnd()
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [scrollToEnd])

  // 在每一帧 visualViewport 同步后立即校准滚动位置，键盘升降全程不跳动
  useEffect(() => {
    if (!viewport) return
    return viewport.subscribeSync(adjustListScroll)
  }, [viewport, adjustListScroll])

  const loadOlder = useCallback(async () => {
    const list = listRef.current
    if (!list || loadingOlderRef.current) return
    loadingOlderRef.current = true
    setLoadingOlder(true)
    restoreRef.current = {
      scrollHeight: list.scrollHeight,
      scrollTop: list.scrollTop,
    }
    try {
      const loaded = await onLoadOlder()
      if (loaded === 0) restoreRef.current = null
    } finally {
      loadingOlderRef.current = false
      setLoadingOlder(false)
    }
  }, [onLoadOlder])

  return (
    <div
      ref={listRef}
      onScroll={(e) => {
        preferStickBottomRef.current = isNearBottom(56)
        if (hasMore && e.currentTarget.scrollTop < LOAD_OLDER_THRESHOLD) {
          void loadOlder()
        }
      }}
      onPointerDown={(e) => {
        tapStartRef.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={(e) => {
        const start = tapStartRef.current
        tapStartRef.current = null
        if (!start) return
        // 轻点消息区空白/内容（非拖拽滚动）时收起输入框与软键盘
        const moved =
          Math.abs(e.clientX - start.x) > 8 || Math.abs(e.clientY - start.y) > 8
        if (moved) return
        const active = document.activeElement
        if (
          active instanceof HTMLElement &&
          (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')
        ) {
          active.blur()
        }
        onDismissComposer?.()
      }}
      className={
        transparentBackground
          ? 'relative z-[1] min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain bg-transparent [-webkit-overflow-scrolling:touch]'
          : 'relative z-[1] min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain bg-background [-webkit-overflow-scrolling:touch]'
      }
    >
      <div
        ref={contentRef}
        className={
          composerExpanded
            ? 'chat-pressable flex min-h-full flex-col gap-3 px-4 pb-[296px] transition-[padding-bottom] duration-200 ease-out'
            : 'chat-pressable flex min-h-full flex-col gap-3 px-4 pb-24 transition-[padding-bottom] duration-200 ease-out'
        }
        style={{ paddingTop: 'calc(max(0.7rem, var(--safe-top)) + 58px)' }}
      >
        {hasMore ? (
          <div className="flex justify-center py-1 text-[12px] text-muted-foreground/70">
            {loadingOlder ? '加载中…' : '上滑查看更早的消息'}
          </div>
        ) : null}

        {messages.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-16 text-[13.5px] text-muted-foreground">
            还没有消息，打个招呼吧
          </div>
        ) : null}

        {messages.map((message, index) => {
          const previous = messages[index - 1]
          const isLast = index === messages.length - 1
          const showDay = !previous || !isSameDay(previous.createdAt, message.createdAt)
          return (
            <div key={message.id} className="flex flex-col gap-3">
              {showDay ? (
                <div className="mt-1 mb-1 flex justify-center select-none">
                  <span className="text-[11.5px] font-medium tracking-wide text-muted-foreground/75">
                    {formatDayLabel(message.createdAt)}
                  </span>
                </div>
              ) : null}
              {/* 只有末尾的失败消息可以重试，避免回复插到更新的对话之后 */}
              <MessageBubble
                message={message}
                contact={contact}
                userProfile={userProfile}
                isFreshDraft={Boolean(freshDraftIds?.[message.id])}
                revealBehind={revealBehind}
                onRetry={isLast ? onRetry : undefined}
                onDraftAction={onDraftAction}
                onOpenMenu={onOpenMessageMenu}
              />
            </div>
          )
        })}

        {quickStarters && quickStarters.length > 0 && onPickStarter ? (
          <div className="flex flex-wrap gap-2 pt-1 pl-[46px]">
            {quickStarters.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onPickStarter(item.prompt)
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--match-ring)]/65 bg-badge-soft/65 px-3 py-1.5 text-left text-[12.5px] font-medium text-badge-soft-fg transition-all hover:bg-badge-soft active:scale-95"
              >
                <Sparkles className="size-3.5 shrink-0 text-[var(--champagne-icon)]" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
