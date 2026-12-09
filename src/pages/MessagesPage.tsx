import { Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { ConversationRow } from '@/components/chat/ConversationRow'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useMessageSearch } from '@/hooks/useMessageSearch'
import { ASSISTANT_ID } from '@/lib/assistant/character'
import { formatAssistantSessionTitle } from '@/lib/utils'
import { useChatStore } from '@/stores/chatStore'

export function MessagesPage() {
  const [query, setQuery] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)

  const conversations = useChatStore((s) => s.conversations)
  const contacts = useChatStore((s) => s.contacts)
  const hydrated = useChatStore((s) => s.hydrated)
  const searchHits = useMessageSearch(query, hydrated)

  const contactMap = useMemo(
    () => new Map(contacts.map((c) => [c.id, c])),
    [contacts],
  )

  const unreadTotal = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unread, 0),
    [conversations],
  )

  const branchCountByContact = useMemo(() => {
    const counts = new Map<string, number>()
    for (const conv of conversations) {
      counts.set(conv.contactId, (counts.get(conv.contactId) ?? 0) + 1)
    }
    return counts
  }, [conversations])

  const latestConvByContact = useMemo(() => {
    const map = new Map<string, string>()
    const byRecent = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt)
    for (const conv of byRecent) {
      if (!map.has(conv.contactId)) {
        map.set(conv.contactId, conv.id)
      }
    }
    return map
  }, [conversations])

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase()
    const byRecent = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt)

    // 未搜索时：每个角色与小助手在最近对话列表只展示 1 条代表入口（多条平行宇宙 IF 线不刷屏）
    let baseList = byRecent
    if (!q) {
      const seenContacts = new Set<string>()
      const assistantList = byRecent.filter((c) => c.contactId === ASSISTANT_ID)
      const representativeAssistant =
        assistantList.find((c) => !c.isDraft) ?? assistantList[0]

      baseList = byRecent.filter((c) => {
        if (c.contactId === ASSISTANT_ID) {
          return c.id === representativeAssistant?.id
        }
        if (seenContacts.has(c.contactId)) return false
        seenContacts.add(c.contactId)
        return true
      })
    }

    return baseList.filter((conv) => {
      if (unreadOnly && conv.unread === 0) return false
      if (!q) return true
      const contact = contactMap.get(conv.contactId)
      return (
        contact?.name.toLowerCase().includes(q) ||
        conv.title?.toLowerCase().includes(q) ||
        conv.lastMessage.toLowerCase().includes(q) ||
        searchHits.has(conv.id)
      )
    })
  }, [conversations, contactMap, query, unreadOnly, searchHits])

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
            placeholder="搜索角色或聊天记录"
            className="w-full bg-transparent text-[16px] text-foreground outline-none placeholder:text-muted-foreground/85"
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
          {/* 我的角色快捷栏：点头像直接进入当前活跃会话聊天，干净利落 */}
          {!query.trim() && !unreadOnly ? (
            <section className="mb-5">
              <div className="flex items-center justify-between px-6">
                <h2 className="text-[13.5px] font-medium text-muted-foreground">
                  我的角色
                </h2>
                <span className="text-[12.5px] font-medium text-muted-foreground/80">
                  {contacts.length} 位
                </span>
              </div>

              <div className="no-scrollbar mt-3.5 flex gap-5 overflow-x-auto px-6 pb-1">
                <Link
                  to="/contacts/new"
                  aria-label="新建或导入角色"
                  className="flex w-[70px] shrink-0 flex-col items-center gap-2 transition-transform active:scale-95"
                >
                  <span className="flex size-[67px] items-center justify-center rounded-full border-[1.5px] border-dashed border-muted-foreground/45 bg-secondary/45 text-muted-foreground transition-colors active:bg-secondary">
                    <Plus className="size-6 stroke-[1.8]" />
                  </span>
                  <span className="w-full truncate text-center text-[13px] font-medium text-muted-foreground">
                    新建/导入
                  </span>
                </Link>

                {contacts.map((contact) => {
                  const latestConvId =
                    latestConvByContact.get(contact.id) ?? contact.id
                  const target = contact.isAssistant
                    ? '/chat/assistant/new'
                    : `/chat/${latestConvId}`

                  return (
                    <Link
                      key={contact.id}
                      to={target}
                      className="flex w-[70px] shrink-0 flex-col items-center gap-2 transition-transform active:scale-95"
                    >
                      <ContactAvatar
                        contact={contact}
                        size="lg"
                        ring={contact.isAssistant ? 'muted' : 'accent'}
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
                  const searching = Boolean(query.trim())
                  const isAssistantConv = Boolean(contact.isAssistant)
                  const branchCount = branchCountByContact.get(contact.id) ?? 1

                  let titleSuffix: string | undefined
                  if (searching && isAssistantConv) {
                    titleSuffix =
                      conversation.title ??
                      formatAssistantSessionTitle(
                        conversation.createdAt ?? conversation.updatedAt,
                      )
                  } else if (!isAssistantConv && (branchCount > 1 || (conversation.title && conversation.title !== '主线'))) {
                    const branchLabel = conversation.title || '主线'
                    titleSuffix =
                      !searching && branchCount > 1
                        ? `${branchLabel} · ${branchCount}线`
                        : branchLabel
                  }

                  return (
                    <ConversationRow
                      key={conversation.id}
                      conversation={conversation}
                      contact={contact}
                      to={
                        isAssistantConv && !searching
                          ? '/chat/assistant/new'
                          : `/chat/${conversation.id}`
                      }
                      titleSuffix={titleSuffix}
                      snippet={
                        searching
                          ? searchHits.get(conversation.id)?.snippet
                          : undefined
                      }
                    />
                  )
                })}
              </div>
            ) : hydrated ? (
              <div className="py-16 text-center">
                <p className="text-[14px] text-muted-foreground">
                  {unreadOnly ? '暂无未读消息' : '没有找到匹配的对话'}
                </p>
              </div>
            ) : null}
          </section>
        </div>
      </ScrollArea>
    </div>
  )
}
