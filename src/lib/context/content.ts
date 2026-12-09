import { formatDraftForContext } from '@/lib/assistant/character'
import { stripModelReply } from '@/lib/chat/text'
import type { ChatCompletionMessage, ChatContentPart } from '@/lib/api/types'
import type { ChatMessage } from '@/types/chat'

export type ImageResolver = (imageId: string) => Promise<string | undefined>

export type ToApiMessageOptions = {
  /** 当前模型是否支持看图 */
  vision: boolean
  /** 这条消息里的图片是否真的发给模型（用来限制历史图片数量，控制成本） */
  includeImage: boolean
  resolveImage: ImageResolver
  /** 时间感知开启时，为最近 20 条历史消息附加的前缀时间戳 */
  timePrefix?: string
}

const DEFAULT_IMAGE_PROMPT = '用户发送了一张图片，请结合图片内容回复。'

function imageNote(caption: string): string {
  return caption
    ? `[用户发送了一张图片，说明：${caption}]`
    : '[用户发送了一张图片]'
}

/** 把库里存的一条消息转换成 OpenAI 的 message；不应进入上下文的消息返回 null */
export async function toApiMessage(
  message: ChatMessage,
  options: ToApiMessageOptions,
): Promise<ChatCompletionMessage | null> {
  if (message.role === 'system' || message.kind === 'modeSwitch') return null
  if (message.status === 'error' || message.status === 'streaming') return null

  const role = message.role === 'user' ? 'user' : 'assistant'

  const withTime = (body: string) =>
    options.timePrefix ? `${options.timePrefix} ${body}` : body

  if (message.kind === 'image' && message.imageId) {
    const caption = message.content.trim()
    if (options.vision && options.includeImage) {
      const dataUrl = await options.resolveImage(message.imageId)
      if (dataUrl) {
        const parts: ChatContentPart[] = [
          { type: 'text', text: withTime(caption || DEFAULT_IMAGE_PROMPT) },
          { type: 'image_url', image_url: { url: dataUrl } },
        ]
        return { role, content: parts }
      }
    }
    return { role, content: withTime(imageNote(caption)) }
  }

  if (message.kind === 'characterDraft' && message.characterDraft) {
    return {
      role: 'assistant',
      content: formatDraftForContext(message.content, message.characterDraft),
    }
  }

  if (message.kind === 'assistantAction' && message.assistantAction) {
    const act = message.assistantAction
    const tag =
      act.type === 'scene_launched'
        ? `[已为「${act.contactName}」开启剧情「${act.title}」(${act.location ?? ''})：${act.summary}]`
        : `[已调教「${act.contactName}」设定：${act.summary}]`
    return {
      role: 'assistant',
      content: [message.content.trim(), tag].filter(Boolean).join('\n'),
    }
  }

  const text =
    role === 'assistant' ? stripModelReply(message.content) : message.content.trim()
  return text ? { role, content: withTime(text) } : null
}
