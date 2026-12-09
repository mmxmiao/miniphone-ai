import type { ChatMessage } from '@/types/chat'

import { getDb } from './client'
import type { MessageSearchHit } from './types'

const MAX_TIMESTAMP = Number.MAX_SAFE_INTEGER

export type ListMessagesOptions = {
  /** 最多返回多少条（取最新的 limit 条） */
  limit: number
  /** 只取早于该时间戳的消息，用于向上翻页 */
  beforeCreatedAt?: number
}

export type MessagePage = {
  /** 按时间升序 */
  messages: ChatMessage[]
  /** 更早之前是否还有消息 */
  hasMore: boolean
}

export async function putMessage(message: ChatMessage): Promise<void> {
  const db = await getDb()
  await db.put('messages', message)
}

export async function putMessages(messages: ChatMessage[]): Promise<void> {
  if (messages.length === 0) return
  const db = await getDb()
  const tx = db.transaction('messages', 'readwrite')
  await Promise.all([...messages.map((m) => tx.store.put(m)), tx.done])
}

export async function getMessage(id: string): Promise<ChatMessage | undefined> {
  const db = await getDb()
  return db.get('messages', id)
}

export async function deleteMessage(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('messages', id)
}

/**
 * 查询某个会话的历史消息：从新往旧取 limit 条，返回时按时间升序。
 * 多取 1 条用来判断是否还有更早的历史。
 */
export async function listMessages(
  conversationId: string,
  options: ListMessagesOptions,
): Promise<MessagePage> {
  const db = await getDb()
  const lower: [string, number] = [conversationId, 0]
  const upper: [string, number] = [
    conversationId,
    options.beforeCreatedAt ?? MAX_TIMESTAMP,
  ]
  const range = IDBKeyRange.bound(lower, upper, false, options.beforeCreatedAt != null)

  const collected: ChatMessage[] = []
  const wanted = options.limit + 1
  let cursor = await db
    .transaction('messages')
    .store.index('by-conversation')
    .openCursor(range, 'prev')

  while (cursor && collected.length < wanted) {
    collected.push(cursor.value)
    cursor = await cursor.continue()
  }

  const hasMore = collected.length > options.limit
  const page = hasMore ? collected.slice(0, options.limit) : collected
  return { messages: page.reverse(), hasMore }
}

/** 给上下文组装用：取最近 limit 条（升序） */
export async function listRecentMessages(
  conversationId: string,
  limit: number,
): Promise<ChatMessage[]> {
  const page = await listMessages(conversationId, { limit })
  return page.messages
}

export async function countMessages(conversationId: string): Promise<number> {
  const db = await getDb()
  const range = IDBKeyRange.bound(
    [conversationId, 0],
    [conversationId, MAX_TIMESTAMP],
  )
  return db.countFromIndex('messages', 'by-conversation', range)
}

export async function deleteConversationMessages(
  conversationId: string,
): Promise<void> {
  const db = await getDb()
  const range = IDBKeyRange.bound(
    [conversationId, 0],
    [conversationId, MAX_TIMESTAMP],
  )
  const tx = db.transaction('messages', 'readwrite')
  let cursor = await tx.store.index('by-conversation').openCursor(range)
  while (cursor) {
    await cursor.delete()
    cursor = await cursor.continue()
  }
  await tx.done
}

/** 删除某个会话中从指定时间戳开始（含/不含）的所有消息，用于剧情回溯 */
export async function deleteMessagesFrom(
  conversationId: string,
  createdAt: number,
  inclusive = true,
): Promise<void> {
  const db = await getDb()
  const range = IDBKeyRange.bound(
    [conversationId, createdAt],
    [conversationId, MAX_TIMESTAMP],
    !inclusive,
    false,
  )
  const tx = db.transaction('messages', 'readwrite')
  let cursor = await tx.store.index('by-conversation').openCursor(range)
  while (cursor) {
    await cursor.delete()
    cursor = await cursor.continue()
  }
  await tx.done
}

/**
 * 全库关键词搜索（仅文本消息）。每个会话只返回最新的一条命中，按时间倒序。
 */
export async function searchMessages(
  keyword: string,
  options?: { limit?: number },
): Promise<MessageSearchHit[]> {
  const needle = keyword.trim().toLowerCase()
  if (!needle) return []

  const db = await getDb()
  const latestByConversation = new Map<string, MessageSearchHit>()
  let cursor = await db.transaction('messages').store.openCursor()

  while (cursor) {
    const message = cursor.value
    if (
      message.kind === 'text' &&
      message.status === 'done' &&
      message.role !== 'system' &&
      message.content.toLowerCase().includes(needle)
    ) {
      const existing = latestByConversation.get(message.conversationId)
      if (!existing || existing.createdAt < message.createdAt) {
        latestByConversation.set(message.conversationId, {
          conversationId: message.conversationId,
          messageId: message.id,
          content: message.content,
          createdAt: message.createdAt,
        })
      }
    }
    cursor = await cursor.continue()
  }

  const hits = [...latestByConversation.values()].sort(
    (a, b) => b.createdAt - a.createdAt,
  )
  return options?.limit ? hits.slice(0, options.limit) : hits
}
