import { supportsVision } from '@/lib/api/config'
import type { ApiConfig, ChatCompletionMessage } from '@/lib/api/types'
import type { UserProfile } from '@/lib/user/profile'
import type { CharacterMoment, ChatMessage, ChatMode, Contact } from '@/types/chat'

import { toApiMessage, type ImageResolver } from './content'
import { buildSystemPrompt } from './prompts'
import {
  buildCurrentTimeMessage,
  formatMessageTimePrefix,
  TIME_STAMPED_HISTORY_COUNT,
} from './time'
import { buildMatchedWorldBookPrompt } from './worldBook'

/** 上下文字数上限（不含图片），超出后从最早的历史开始裁剪 */
export const MAX_CONTEXT_CHARS = 24_000
/** 一次请求最多携带多少张历史图片，更早的图片只保留文字占位 */
export const MAX_IMAGES_PER_REQUEST = 3
/** 每张图片折算的字数，仅用于估算上下文大小 */
const IMAGE_CHAR_COST = 1_000

export type BuildContextInput = {
  contact: Contact
  mode: ChatMode
  config: ApiConfig
  userProfile?: UserProfile
  /** 从「此刻切片」带入的隐式状态 */
  pendingMoment?: CharacterMoment
  /** 当前平行线存档专属的「我的身份」设定 */
  branchPersonaOverride?: string
  /** 是否开启时间感知：为最近 20 条历史消息附带时间，并在末尾追加一条当前时间消息 */
  timeAwareness?: boolean
  /** 仅小助手使用：当前已有角色名录，供随身调教与导演工具识别角色 */
  assistantRosterPrompt?: string
  /** 当前现实时间戳（默认 Date.now()） */
  now?: number
  /** 按时间升序，已包含本轮用户消息 */
  history: ChatMessage[]
  /** 「快进剧情」的临时用户指令，不入库 */
  transientTurn?: string
  resolveImage: ImageResolver
}

function estimateChars(message: ChatCompletionMessage): number {
  if (!message.content) return 0
  if (typeof message.content === 'string') return message.content.length
  return message.content.reduce(
    (sum, part) =>
      sum + (part.type === 'text' ? part.text.length : IMAGE_CHAR_COST),
    0,
  )
}

/** 找出最近 N 张图片消息的 id，其余图片不随请求发送 */
function pickRecentImageIds(history: ChatMessage[]): Set<string> {
  const ids = new Set<string>()
  for (let i = history.length - 1; i >= 0 && ids.size < MAX_IMAGES_PER_REQUEST; i--) {
    const message = history[i]
    if (message.kind === 'image' && message.imageId) ids.add(message.id)
  }
  return ids
}

/** 找出可进入上下文的最近 20 条历史消息 id（供时间感知标注时间戳） */
function pickRecentTimeStampedIds(history: ChatMessage[]): {
  stampedIds: Set<string>
  validMessages: ChatMessage[]
} {
  const validMessages = history.filter(
    (m) =>
      m.role !== 'system' &&
      m.kind !== 'modeSwitch' &&
      m.status !== 'error' &&
      m.status !== 'streaming',
  )
  const recent = validMessages.slice(-TIME_STAMPED_HISTORY_COUNT)
  return {
    stampedIds: new Set(recent.map((m) => m.id)),
    validMessages,
  }
}

/**
 * 组装发给模型的 messages：
 * system（规则 + 人设）→ 历史对话（时间感知开启时，最近 20 条附带真实时间戳）→ 本轮临时指令（可选）→ 当前时间消息（可选）
 * 超出字数上限时，从最早的历史开始丢弃，且保证首条对话为 user。
 */
export async function buildContextMessages(
  input: BuildContextInput,
): Promise<ChatCompletionMessage[]> {
  const {
    contact,
    mode,
    config,
    userProfile,
    pendingMoment,
    branchPersonaOverride,
    timeAwareness = false,
    assistantRosterPrompt,
    now = Date.now(),
    history,
    transientTurn,
    resolveImage,
  } = input
  const vision = supportsVision(config)
  const useTimeAwareness = Boolean(timeAwareness && !contact.isAssistant)
  const recentImages = pickRecentImageIds(history)
  const { stampedIds, validMessages } = useTimeAwareness
    ? pickRecentTimeStampedIds(history)
    : { stampedIds: new Set<string>(), validMessages: [] }

  // 当时间感知开启时，只把最近 20 条历史对话塞入上下文时间窗口（兼顾清晰时间线与 Token 效率），
  // 若希望保留更早无时间戳对话则仅做标注；此处保留完整历史并对最新 20 条标注时间，确保最近 20 条必然被完整纳入上下文。
  const historySlice = useTimeAwareness
    ? history.slice(
        Math.max(
          0,
          history.findIndex(
            (m) => m.id === validMessages[Math.max(0, validMessages.length - TIME_STAMPED_HISTORY_COUNT)]?.id,
          ),
        ),
      )
    : history

  const converted: ChatCompletionMessage[] = []
  for (const message of historySlice) {
    const apiMessage = await toApiMessage(message, {
      vision,
      includeImage: recentImages.has(message.id),
      resolveImage,
      timePrefix:
        useTimeAwareness && stampedIds.has(message.id)
          ? formatMessageTimePrefix(message.createdAt)
          : undefined,
    })
    if (apiMessage) converted.push(apiMessage)
  }

  if (transientTurn?.trim()) {
    converted.push({ role: 'user', content: transientTurn.trim() })
  }

  const worldBookPrompt = !contact.isAssistant
    ? buildMatchedWorldBookPrompt(contact, history, userProfile?.name)
    : ''

  const system: ChatCompletionMessage = {
    role: 'system',
    content: buildSystemPrompt(contact, mode, userProfile, pendingMoment, {
      timeAwareness: useTimeAwareness,
      assistantRosterPrompt,
      worldBookPrompt,
      branchPersonaOverride,
    }),
  }

  // 计算与上一条历史消息的时间间隔（排除刚发出的本轮用户消息）
  const previousMsg = transientTurn?.trim()
    ? validMessages[validMessages.length - 1]
    : validMessages[validMessages.length - 2]

  const currentTimeMessage: ChatCompletionMessage | null = useTimeAwareness
    ? {
        role: 'system',
        content: buildCurrentTimeMessage(now, previousMsg?.createdAt),
      }
    : null

  let total =
    estimateChars(system) +
    (currentTimeMessage ? estimateChars(currentTimeMessage) : 0) +
    converted.reduce((n, m) => n + estimateChars(m), 0)
  let start = 0
  while (total > MAX_CONTEXT_CHARS && start < converted.length - 1) {
    total -= estimateChars(converted[start])
    start += 1
  }
  // 部分服务要求 system 之后第一条必须是 user
  while (start < converted.length - 1 && converted[start].role !== 'user') {
    start += 1
  }

  const finalMessages: ChatCompletionMessage[] = [system, ...converted.slice(start)]
  if (currentTimeMessage) {
    finalMessages.push(currentTimeMessage)
  }
  return finalMessages
}
