import { create } from 'zustand'

import type { ChatMessage, Contact, Conversation } from '@/types/chat'

const now = Date.now()
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const seedContacts: Contact[] = [
  {
    id: 'c1',
    name: '林屿',
    age: 24,
    subtitle: '在线 · 城市漫步与咖啡',
    bio: '喜欢傍晚散步、胶片摄影和养一只叫花生的小狗。',
    palette: 'sand',
    avatarUrl:
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&crop=faces&w=240&h=240&q=85',
    online: true,
    isNewMatch: false,
  },
  {
    id: 'c2',
    name: '苏晴',
    age: 23,
    subtitle: '在线 · 策展与独立书店',
    bio: '常驻社区咖啡馆，随时可以一起聊电影和展览。',
    palette: 'peach',
    avatarUrl:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&crop=faces&w=240&h=240&q=85',
    online: true,
    isNewMatch: true,
  },
  {
    id: 'c3',
    name: '林夏',
    age: 25,
    subtitle: '胶片与周末短途',
    bio: '把日常拍成 36 张底片，偶尔写一点旅行手记。',
    palette: 'sage',
    avatarUrl:
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&crop=faces&w=240&h=240&q=85',
    online: true,
    isNewMatch: true,
  },
  {
    id: 'c4',
    name: '陈默',
    age: 26,
    subtitle: '建筑设计与黑胶',
    bio: '偏爱安静的光影空间，睡前听一点爵士乐。',
    palette: 'mist',
    avatarUrl:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&crop=faces&w=240&h=240&q=85',
    online: false,
    isNewMatch: true,
  },
  {
    id: 'c5',
    name: '周舟',
    age: 27,
    subtitle: '沿江慢跑 · 播客重度听众',
    bio: '每周三次沿江夜跑，喜欢聊有意思的小众播客。',
    palette: 'lavender',
    avatarUrl:
      'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&crop=faces&w=240&h=240&q=85',
    online: false,
    isNewMatch: true,
  },
]

const seedConversations: Conversation[] = [
  {
    id: 'conv-1',
    contactId: 'c1',
    lastMessage: '它叫什么名字？看起来是最棒的散步搭子。',
    updatedAt: now - 2 * MINUTE,
    unread: 2,
  },
  {
    id: 'conv-2',
    contactId: 'c2',
    lastMessage: '周末一起去那家新开的社区咖啡馆吗？',
    updatedAt: now - 6 * MINUTE,
    unread: 1,
  },
  {
    id: 'conv-3',
    contactId: 'c4',
    lastMessage: '刚看完你推荐的展，光影真的很温柔。',
    updatedAt: now - 1 * DAY - 2 * HOUR,
    unread: 0,
  },
  {
    id: 'conv-4',
    contactId: 'c3',
    lastMessage: '胶片洗出来了，晚点发给你看！',
    updatedAt: now - 1 * DAY - 5 * HOUR,
    unread: 0,
  },
  {
    id: 'conv-5',
    contactId: 'c5',
    lastMessage: '沿江步道傍晚的风特别舒服。',
    updatedAt: now - 3 * DAY,
    unread: 0,
  },
]

const seedMessages: ChatMessage[] = [
  {
    id: 'm1',
    conversationId: 'conv-1',
    role: 'assistant',
    content: '刚路过公园，看到一只和你头像很像的小狗。',
    createdAt: now - 32 * MINUTE,
    status: 'done',
  },
  {
    id: 'm2',
    conversationId: 'conv-1',
    role: 'user',
    content: '哈哈真的吗？我家的每次出门都跑得比我还快。',
    createdAt: now - 25 * MINUTE,
    status: 'done',
  },
  {
    id: 'm3',
    conversationId: 'conv-1',
    role: 'assistant',
    content: '它叫什么名字？看起来是最棒的散步搭子。',
    createdAt: now - 14 * MINUTE,
    status: 'done',
  },
  {
    id: 'm4',
    conversationId: 'conv-2',
    role: 'assistant',
    content: '周末一起去那家新开的社区咖啡馆吗？',
    createdAt: now - 95 * MINUTE,
    status: 'done',
  },
  {
    id: 'm5',
    conversationId: 'conv-3',
    role: 'assistant',
    content: '刚看完你推荐的展，光影真的很温柔。',
    createdAt: now - 1 * DAY - 2 * HOUR,
    status: 'done',
  },
  {
    id: 'm6',
    conversationId: 'conv-4',
    role: 'assistant',
    content: '胶片洗出来了，晚点发给你看！',
    createdAt: now - 1 * DAY - 5 * HOUR,
    status: 'done',
  },
  {
    id: 'm7',
    conversationId: 'conv-5',
    role: 'assistant',
    content: '沿江步道傍晚的风特别舒服。',
    createdAt: now - 3 * DAY,
    status: 'done',
  },
]

interface ChatState {
  contacts: Contact[]
  conversations: Conversation[]
  messages: ChatMessage[]
  markConversationRead: (conversationId: string) => void
  sendMessage: (
    conversationId: string,
    payload: { content?: string; imageId?: string },
  ) => void
}

export const useChatStore = create<ChatState>((set) => ({
  contacts: seedContacts,
  conversations: seedConversations,
  messages: seedMessages,

  markConversationRead: (conversationId) => {
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === conversationId ? { ...c, unread: 0 } : c,
      ),
    }))
  },

  sendMessage: (conversationId, payload) => {
    const trimmed = (payload.content ?? '').trim()
    const imageId = payload.imageId
    if (!trimmed && !imageId) return

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      conversationId,
      role: 'user',
      content: trimmed,
      imageId,
      createdAt: Date.now(),
      status: 'done',
    }

    const assistantId = crypto.randomUUID()
    const assistantMessage: ChatMessage = {
      id: assistantId,
      conversationId,
      role: 'assistant',
      content: '',
      createdAt: Date.now() + 1,
      status: 'streaming',
    }

    const preview = trimmed || '[图片]'

    set((state) => ({
      messages: [...state.messages, userMessage, assistantMessage],
      conversations: state.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              lastMessage: preview,
              updatedAt: userMessage.createdAt,
              unread: 0,
            }
          : c,
      ),
    }))

    const reply = imageId
      ? '收到这张图啦，质感很不错！可以再跟我讲讲当时的场景吗？'
      : '听起来很舒服，我也喜欢这种不紧不慢的节奏。'

    let index = 0
    const tick = () => {
      index += 1
      const slice = reply.slice(0, index)
      set((state) => ({
        messages: state.messages.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: slice,
                status: index >= reply.length ? 'done' : 'streaming',
              }
            : m,
        ),
      }))

      if (index < reply.length) {
        window.setTimeout(tick, 32)
      } else {
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === conversationId
              ? { ...c, lastMessage: reply, updatedAt: Date.now() }
              : c,
          ),
        }))
      }
    }

    window.setTimeout(tick, 450)
  },
}))