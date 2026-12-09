import { kvGet, kvSet } from '@/lib/db'

export const CHAT_PREFS_KV_KEY = 'chatPreferences'

export type ChatPreferences = {
  /** 是否开启时间感知：为最近 20 条历史附上时间并追加当前时间消息 */
  timeAwareness: boolean
}

export const DEFAULT_CHAT_PREFERENCES: ChatPreferences = {
  timeAwareness: true,
}

export function normalizeChatPreferences(raw: unknown): ChatPreferences {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CHAT_PREFERENCES }
  const data = raw as Partial<ChatPreferences>
  return {
    timeAwareness:
      typeof data.timeAwareness === 'boolean'
        ? data.timeAwareness
        : DEFAULT_CHAT_PREFERENCES.timeAwareness,
  }
}

export async function loadChatPreferences(): Promise<ChatPreferences> {
  const stored = await kvGet<unknown>(CHAT_PREFS_KV_KEY)
  return normalizeChatPreferences(stored)
}

export async function persistChatPreferences(
  prefs: ChatPreferences,
): Promise<void> {
  await kvSet(CHAT_PREFS_KV_KEY, prefs)
}
