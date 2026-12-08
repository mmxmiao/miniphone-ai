import type { ChatMode } from '@/types/chat'

export const DEFAULT_CHAT_MODE: ChatMode = 'im'

export function normalizeChatMode(value: unknown): ChatMode {
  return value === 'scene' ? 'scene' : 'im'
}

export function chatModeLabel(mode: ChatMode): string {
  return mode === 'scene' ? '剧情' : '线上'
}

export function oppositeChatMode(mode: ChatMode): ChatMode {
  return mode === 'scene' ? 'im' : 'scene'
}

export function modeSwitchText(mode: ChatMode): string {
  return mode === 'scene' ? '已切换至剧情模式' : '已切换至线上模式'
}

const MODE_COMMANDS: ReadonlyArray<{ mode: ChatMode; pattern: RegExp }> = [
  { mode: 'scene', pattern: /^(切换|进入)(线下|剧情)(模式)?$/ },
  { mode: 'im', pattern: /^(切换|进入)(线上|微信)(模式)?$/ },
]

/** 识别用户直接输入的「切换剧情模式」等口令 */
export function parseModeCommand(text: string): ChatMode | null {
  const value = text.trim()
  if (!value) return null
  for (const { mode, pattern } of MODE_COMMANDS) {
    if (pattern.test(value)) return mode
  }
  return null
}
