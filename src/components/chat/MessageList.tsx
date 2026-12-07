import { useEffect, useRef } from 'react'

import { MessageBubble } from '@/components/chat/MessageBubble'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { ChatMessage } from '@/types/chat'

type MessageListProps = {
  messages: ChatMessage[]
}

export function MessageList({ messages }: MessageListProps) {
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  return (
    <ScrollArea className="min-h-0 flex-1 bg-background">
      <div className="flex flex-col gap-3 px-5 pt-4 pb-5">
        <div className="mb-1 flex justify-center">
          <span className="text-[11.5px] font-medium tracking-wide text-muted-foreground/75">
            今天
          </span>
        </div>
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
        <div ref={endRef} className="h-px shrink-0" />
      </div>
    </ScrollArea>
  )
}