import type { ChatMessage } from '@/types/chat'

const REASONING_BLOCKS: readonly RegExp[] = [
  /<think\b[^>]*>[\s\S]*?<\/think>/gi,
  /<thinking\b[^>]*>[\s\S]*?<\/thinking>/gi,
  /<reasoning\b[^>]*>[\s\S]*?<\/reasoning>/gi,
]

const REASONING_UNCLOSED: readonly RegExp[] = [
  /<think\b[^>]*>[\s\S]*$/gi,
  /<thinking\b[^>]*>[\s\S]*$/gi,
  /<reasoning\b[^>]*>[\s\S]*$/gi,
]

/**
 * 去掉模型的思考链（<think>…</think> 等）。
 * 流式过程中尚未闭合的思考块也会被整体隐藏，避免思考内容闪现。
 */
export function stripModelReply(text: string): string {
  let result = text
  let previous: string
  do {
    previous = result
    for (const pattern of REASONING_BLOCKS) {
      result = result.replace(pattern, '')
    }
  } while (result !== previous)

  for (const pattern of REASONING_UNCLOSED) {
    result = result.replace(pattern, '')
  }
  return result.trim()
}

/** 线上模式下，模型用空行分隔的每一段对应一个气泡 */
export function splitBubbles(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}

/** 会话列表里展示的最后一条消息摘要 */
export function previewText(
  message: Pick<ChatMessage, 'kind' | 'content' | 'characterDraft'>,
): string {
  if (message.kind === 'image') {
    const caption = message.content.trim()
    return caption ? `[图片] ${caption}` : '[图片]'
  }
  if (message.kind === 'characterDraft' && message.characterDraft) {
    return `[角色草稿] ${message.characterDraft.name}`
  }
  return message.content.trim()
}

/** 搜索命中时，截取关键词附近的片段 */
export function makeSnippet(
  content: string,
  keyword: string,
  before = 14,
  after = 28,
): string {
  const flat = content.replace(/\s+/g, ' ').trim()
  const index = flat.toLowerCase().indexOf(keyword.toLowerCase())
  if (index < 0) return flat.slice(0, before + after)

  const start = Math.max(0, index - before)
  const end = Math.min(flat.length, index + keyword.length + after)
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`
}
