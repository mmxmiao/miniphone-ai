import {
  ASSISTANT_CONTACT,
  ASSISTANT_ID,
  ASSISTANT_WELCOME_MESSAGE,
} from '@/lib/assistant/character'
import { createId } from '@/lib/id'
import { formatAssistantSessionTitle } from '@/lib/utils'
import type { ChatMessage, Conversation } from '@/types/chat'

/** 旧版演示数据 ID，用于自动清理历史测试数据 */
export const LEGACY_MOCK_CONVERSATION_IDS = [
  'conv-1',
  'conv-2',
  'conv-3',
  'conv-4',
  'conv-5',
] as const

export const ASSISTANT_WELCOME_PREVIEW = '哟，来啦～今天想折腾一个什么角色？'

export { ASSISTANT_CONTACT, ASSISTANT_ID }

export function createAssistantSessionId(): string {
  return `${ASSISTANT_ID}-${createId()}`
}

export function buildAssistantConversation(
  now: number,
  options?: { id?: string; isDraft?: boolean },
): Conversation {
  return {
    id: options?.id ?? createAssistantSessionId(),
    contactId: ASSISTANT_ID,
    title: formatAssistantSessionTitle(now),
    createdAt: now,
    isDraft: options?.isDraft,
    lastMessage: ASSISTANT_WELCOME_PREVIEW,
    updatedAt: now,
    unread: 0,
    mode: 'im',
  }
}

export function buildAssistantWelcomeMessage(
  now: number,
  conversationId = ASSISTANT_ID,
): ChatMessage {
  return {
    id: createId(),
    conversationId,
    role: 'assistant',
    kind: 'text',
    content: ASSISTANT_WELCOME_MESSAGE,
    channel: 'im',
    createdAt: now,
    status: 'done',
  }
}
