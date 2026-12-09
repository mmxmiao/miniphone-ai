import { Link } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { cn, formatMessageTime } from '@/lib/utils'
import type { Contact, Conversation } from '@/types/chat'

type ConversationRowProps = {
  conversation: Conversation
  contact: Contact
  /** 覆盖跳转路径（如小助手从列表进入时自动开新会话） */
  to?: string
  /** 附加标题标签（如搜索命中具体历史小助手会话时展示时间标题） */
  titleSuffix?: string
  /** 搜索聊天记录命中的片段，有值时替代最后一条消息展示 */
  snippet?: string
}

export function ConversationRow({
  conversation,
  contact,
  to,
  titleSuffix,
  snippet,
}: ConversationRowProps) {
  const hasUnread = conversation.unread > 0

  return (
    <Link
      to={to ?? `/chat/${conversation.id}`}
      className="group flex items-center gap-3.5 rounded-2xl px-2 py-3 transition-colors duration-150 active:bg-secondary/90"
    >
      <ContactAvatar contact={contact} size="md" />

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span className="truncate text-[16px] font-semibold tracking-[-0.015em] text-foreground">
              {contact.name}
              {contact.age ? (
                <span className="font-normal text-foreground/80">
                  , {contact.age}
                </span>
              ) : null}
            </span>
            {titleSuffix ? (
              <span className="shrink-0 text-[11.5px] font-normal text-muted-foreground/85">
                {titleSuffix}
              </span>
            ) : null}
          </div>

          <time
            className={cn(
              'shrink-0 text-[12px] tabular-nums',
              hasUnread
                ? 'font-medium text-foreground/80'
                : 'font-normal text-muted-foreground/85',
            )}
            dateTime={new Date(conversation.updatedAt).toISOString()}
          >
            {formatMessageTime(conversation.updatedAt)}
          </time>
        </div>

        <div className="mt-1 flex items-center justify-between gap-3">
          <p
            className={cn(
              'truncate text-[14px] leading-snug',
              hasUnread
                ? 'text-foreground/85'
                : 'text-muted-foreground',
            )}
          >
            {snippet ?? conversation.lastMessage}
          </p>

          {hasUnread ? (
            <span className="flex h-[20px] min-w-[20px] shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
              {conversation.unread > 99 ? '99+' : conversation.unread}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  )
}