import { Search, SlidersHorizontal, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { ConversationRow } from '@/components/chat/ConversationRow'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useChatStore } from '@/stores/chatStore'

export function MessagesPage() {
  const [query, setQuery] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)

  const conversations = useChatStore((s) => s.conversations)
  const contacts = useChatStore((s) => s.contacts)

  const contactMap = useMemo(
    () => new Map(contacts.map((c) => [c.id, c])),
    [contacts],
  )

  const unreadTotal = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unread, 0),
    [conversations],
  )

  const newMatches = useMemo(
    () =>
      conversations.filter((conv) => contactMap.get(conv.contactId)?.isNewMatch),
    [conversations, contactMap],
  )

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...conversations]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((conv) => {
        if (unreadOnly && conv.unread === 0) return false
        if (!q) return true
        const contact = contactMap.get(conv.contactId)
        return (
          contact?.name.toLowerCase().includes(q) ||
          conv.lastMessage.toLowerCase().includes(q)
        )
      })
  }, [conversations, contactMap, query, unreadOnly])

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      {/* 顶部标题区 */}
      <header
        className="shrink-0 px-6 pb-4"
        style={{ paddingTop: 'max(1.25rem, var(--safe-top))' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[28px] leading-none font-bold tracking-[-0.03em] text-foreground">
              消息
            </h1>
            {unreadTotal > 0 ? (
              <span className="rounded-full bg-badge-soft px-2.5 py-1 text-[12px] leading-none font-medium text-badge-soft-fg">
                {unreadTotal} 条未读
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setUnreadOnly((v) => !v)}
            aria-pressed={unreadOnly}
            aria-label={unreadOnly ? '显示全部对话' : '仅看未读'}
            title={unreadOnly ? '显示全部对话' : '仅看未读'}
            className={`flex size-9 items-center justify-center rounded-full transition-colors ${
              unreadOnly
                ? 'bg-accent text-primary'
                : 'text-foreground/75 hover:bg-secondary'
            }`}
          >
            <SlidersHorizontal className="size-[18px] stroke-[1.85]" />
          </button>
        </div>

        {/* 胶囊搜索栏 */}
        <div className="mt-4 flex h-[44px] items-center gap-2.5 rounded-full bg-secondary px-4 transition-shadow focus-within:ring-1 focus-within:ring-primary/25">
          <Search className="size-[16px] shrink-0 text-muted-foreground stroke-[1.9]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索联系人或聊天记录"
            className="w-full bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted-foreground/85"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="flex size-5 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="pb-6">
          {/* 新匹配 */}
          {!query.trim() && !unreadOnly && newMatches.length > 0 ? (
            <section className="mb-5">
              <div className="flex items-center justify-between px-6">
                <h2 className="text-[13.5px] font-medium text-muted-foreground">
                  新匹配
                </h2>
                <span className="text-[13px] font-medium text-badge-soft-fg">
                  {newMatches.length} 位
                </span>
              </div>

              <div className="no-scrollbar mt-3.5 flex gap-5 overflow-x-auto px-6 pb-1">
                {newMatches.map((conv, idx) => {
                  const contact = contactMap.get(conv.contactId)
                  if (!contact) return null
                  return (
                    <Link
                      key={conv.id}
                      to={`/chat/${conv.id}`}
                      className="flex w-[70px] shrink-0 flex-col items-center gap-2 transition-transform active:scale-95"
                    >
                      <ContactAvatar
                        contact={contact}
                        size="lg"
                        ring={idx < 2 ? 'accent' : 'muted'}
                      />
                      <span className="w-full truncate text-center text-[13px] font-medium text-foreground/90">
                        {contact.name}
                      </span>
                    </Link>
                  )
                })}
              </div>
            </section>
          ) : null}

          {/* 最近对话 */}
          <section className="px-4">
            <div className="mb-1 flex items-center justify-between px-2">
              <h2 className="text-[13.5px] font-medium text-muted-foreground">
                {unreadOnly ? '未读对话' : '最近对话'}
              </h2>
            </div>

            {sorted.length > 0 ? (
              <div className="space-y-0.5">
                {sorted.map((conversation) => {
                  const contact = contactMap.get(conversation.contactId)
                  if (!contact) return null
                  return (
                    <ConversationRow
                      key={conversation.id}
                      conversation={conversation}
                      contact={contact}
                    />
                  )
                })}
              </div>
            ) : (
              <div className="py-16 text-center">
                <p className="text-[14px] text-muted-foreground">
                  {unreadOnly ? '暂无未读消息' : '没有找到匹配的对话'}
                </p>
              </div>
            )}
          </section>
        </div>
      </ScrollArea>
    </div>
  )
}