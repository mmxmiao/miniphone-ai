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

const ECHOED_TIMESTAMP_RE =
  /^\s*\[\d{1,2}-\d{1,2}\s+周[日一二三四五六]\s+\d{1,2}:\d{2}\]\s*/

/**
 * 去掉模型的思考链（<think>…</think> 等），以及少数弱模型可能顺手复读的时间前缀。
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
  return result.replace(ECHOED_TIMESTAMP_RE, '').trim()
}

export type ParsedUnsentDraft = {
  /** 解析出的未发出心声（完整闭合后有值） */
  draft?: string
  /** 去掉草稿标签后的可见正文 */
  content: string
  /** 流式阶段正在输出 [[DRAFT:...]] 但尚未闭合 */
  pendingDraft: boolean
}

const DRAFT_CLOSED_RE = /^\s*\[\[DRAFT[:：]\s*([\s\S]*?)\s*\]\]\s*/i
const DRAFT_OPEN_PREFIX_RE = /^\s*\[(?:\[(?:D(?:R(?:A(?:F(?:T(?:[:：][\s\S]*)?)?)?)?)?)?)?$/i

/**
 * 从线上回复里剥离可选的 [[DRAFT:写了一半又删掉的话]]。
 * 流式输出尚未闭合时同样隐藏原始标签，防止代码标记闪烁。
 */
export function parseUnsentDraft(text: string): ParsedUnsentDraft {
  if (!text) return { content: '', pendingDraft: false }

  const closed = DRAFT_CLOSED_RE.exec(text)
  if (closed) {
    const rawDraft = closed[1].replace(/\s+/g, ' ').trim()
    const content = text.slice(closed[0].length).trimStart()
    return {
      draft: rawDraft ? rawDraft.slice(0, 80) : undefined,
      content,
      pendingDraft: false,
    }
  }

  if (DRAFT_OPEN_PREFIX_RE.test(text)) {
    return { content: '', pendingDraft: true }
  }

  return { content: text, pendingDraft: false }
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
  message: Pick<
    ChatMessage,
    'kind' | 'content' | 'characterDraft' | 'assistantAction'
  >,
): string {
  if (message.kind === 'image') {
    const caption = message.content.trim()
    return caption ? `[图片] ${caption}` : '[图片]'
  }
  if (message.kind === 'characterDraft' && message.characterDraft) {
    return `[角色草稿] ${message.characterDraft.name}`
  }
  if (message.kind === 'assistantAction' && message.assistantAction) {
    return message.assistantAction.type === 'scene_launched'
      ? `[新剧情] ${message.assistantAction.title}`
      : `[已调教] ${message.assistantAction.contactName}`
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
