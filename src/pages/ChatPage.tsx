import { useEffect, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { MessageList } from '@/components/chat/MessageList'
import { AppViewport } from '@/components/shell/AppViewport'
import { ChatComposer } from '@/components/shell/ChatComposer'
import { ChatHeader } from '@/components/shell/ChatHeader'
import { useChatStore } from '@/stores/chatStore'

export function ChatPage() {
  const { conversationId = '' } = useParams()
  const navigate = useNavigate()

  const conversation = useChatStore((s) =>
    s.conversations.find((c) => c.id === conversationId),
  )
  const contact = useChatStore((s) => {
    const conv = s.conversations.find((c) => c.id === conversationId)
    return conv ? s.contacts.find((c) => c.id === conv.contactId) : undefined
  })
  const allMessages = useChatStore((s) => s.messages)
  const markConversationRead = useChatStore((s) => s.markConversationRead)
  const sendMessage = useChatStore((s) => s.sendMessage)

  const hasConversation = Boolean(conversation)
  const unreadCount = conversation?.unread ?? 0

  const messages = useMemo(
    () =>
      allMessages
        .filter((m) => m.conversationId === conversationId)
        .sort((a, b) => a.createdAt - b.createdAt),
    [allMessages, conversationId],
  )

  useEffect(() => {
    if (!conversationId || !hasConversation) {
      navigate('/messages', { replace: true })
      return
    }
    if (unreadCount > 0) {
      markConversationRead(conversationId)
    }
  }, [conversationId, hasConversation, unreadCount, markConversationRead, navigate])

  if (!conversation || !contact) {
    return null
  }

  return (
    <AppViewport>
      <ChatHeader contact={contact} />
      <div className="flex min-h-0 flex-1 flex-col">
        <MessageList messages={messages} />
      </div>
      <ChatComposer
        onSend={(payload) => sendMessage(conversationId, payload)}
      />
    </AppViewport>
  )
}