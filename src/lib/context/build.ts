import { supportsVision } from '@/lib/api/config'
import type { ApiConfig, ChatCompletionMessage } from '@/lib/api/types'
import type { ChatMessage, ChatMode, Contact } from '@/types/chat'

import { toApiMessage, type ImageResolver } from './content'
import { buildSystemPrompt } from './prompts'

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

/**
 * 组装发给模型的 messages：
 * system（规则 + 人设）→ 历史对话 → 本轮临时指令（可选）
 * 超出字数上限时，从最早的历史开始丢弃，且保证首条对话为 user。
 */
export async function buildContextMessages(
  input: BuildContextInput,
): Promise<ChatCompletionMessage[]> {
  const { contact, mode, config, history, transientTurn, resolveImage } = input
  const vision = supportsVision(config)
  const recentImages = pickRecentImageIds(history)

  const converted: ChatCompletionMessage[] = []
  for (const message of history) {
    const apiMessage = await toApiMessage(message, {
      vision,
      includeImage: recentImages.has(message.id),
      resolveImage,
    })
    if (apiMessage) converted.push(apiMessage)
  }

  if (transientTurn?.trim()) {
    converted.push({ role: 'user', content: transientTurn.trim() })
  }

  const system: ChatCompletionMessage = {
    role: 'system',
    content: buildSystemPrompt(contact, mode),
  }

  let total = estimateChars(system) + converted.reduce((n, m) => n + estimateChars(m), 0)
  let start = 0
  while (total > MAX_CONTEXT_CHARS && start < converted.length - 1) {
    total -= estimateChars(converted[start])
    start += 1
  }
  // 部分服务要求 system 之后第一条必须是 user
  while (start < converted.length - 1 && converted[start].role !== 'user') {
    start += 1
  }

  return [system, ...converted.slice(start)]
}
