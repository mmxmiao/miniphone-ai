import { useEffect, useState } from 'react'

import { getImageObjectUrl, revokeObjectUrl } from '@/lib/db'
import { cn } from '@/lib/utils'
import type { ChatMessage } from '@/types/chat'

type MessageBubbleProps = {
  message: ChatMessage
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user'
  const isStreaming =
    message.role === 'assistant' && message.status === 'streaming'
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined)

  useEffect(() => {
    if (!message.imageId) return
    let active = true
    let createdUrl: string | undefined

    getImageObjectUrl(message.imageId).then((url) => {
      if (!active) {
        if (url) revokeObjectUrl(url)
        return
      }
      createdUrl = url
      setImageUrl(url)
    })

    return () => {
      active = false
      if (createdUrl) revokeObjectUrl(createdUrl)
    }
  }, [message.imageId])

  const hasText = message.content.length > 0

  return (
    <div
      className={cn('flex w-full', isUser ? 'justify-end' : 'justify-start')}
    >
      <div
        className={cn(
          'max-w-[min(78%,20.5rem)] overflow-hidden text-[15px] leading-[1.58] tracking-[-0.005em] break-words',
          isUser
            ? 'rounded-[22px] rounded-br-[6px] bg-primary text-primary-foreground'
            : 'rounded-[22px] rounded-bl-[6px] bg-secondary text-foreground',
          imageUrl && !hasText ? 'p-1.5' : 'px-4 py-2.5',
        )}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt="聊天图片"
            className={cn(
              'max-h-64 w-full rounded-[16px] object-cover',
              hasText && 'mb-2',
            )}
          />
        ) : null}

        {isStreaming && !hasText ? (
          <span className="flex items-center gap-1 py-1.5" aria-label="对方正在输入">
            <span className="animate-typing-dot size-1.5 rounded-full bg-current" />
            <span
              className="animate-typing-dot size-1.5 rounded-full bg-current"
              style={{ animationDelay: '0.18s' }}
            />
            <span
              className="animate-typing-dot size-1.5 rounded-full bg-current"
              style={{ animationDelay: '0.36s' }}
            />
          </span>
        ) : hasText ? (
          <p className="whitespace-pre-wrap">
            {message.content}
            {isStreaming ? (
              <span className="ml-1 inline-block size-1.5 animate-pulse rounded-full bg-current align-middle opacity-65" />
            ) : null}
          </p>
        ) : null}
      </div>
    </div>
  )
}