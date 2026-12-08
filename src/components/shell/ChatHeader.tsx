import { BookOpen, ChevronLeft, MessageCircle, MoreHorizontal } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { chatModeLabel, oppositeChatMode } from '@/lib/chat/mode'
import { cn } from '@/lib/utils'
import type { ChatMode, Contact } from '@/types/chat'

type ChatHeaderProps = {
  contact: Contact
  mode: ChatMode
  generating: boolean
  onSwitchMode: (mode: ChatMode) => void
}

export function ChatHeader({
  contact,
  mode,
  generating,
  onSwitchMode,
}: ChatHeaderProps) {
  const navigate = useNavigate()
  const nextMode = oppositeChatMode(mode)
  const ModeIcon = mode === 'scene' ? BookOpen : MessageCircle

  const status = generating
    ? contact.isAssistant
      ? '思考中…'
      : mode === 'scene'
        ? '剧情生成中…'
        : '对方正在输入…'
    : contact.subtitle

  return (
    <header
      className="flex shrink-0 items-center gap-2 border-b border-border/80 bg-background/90 px-3 pb-3 backdrop-blur-2xl"
      style={{ paddingTop: 'max(0.7rem, var(--safe-top))' }}
    >
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="返回"
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground transition-colors active:bg-secondary"
      >
        <ChevronLeft className="size-[22px] stroke-[1.9]" />
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-3">
        <ContactAvatar contact={contact} size="sm" showOnline />
        <div className="min-w-0">
          <p className="truncate text-[16px] leading-tight font-semibold tracking-[-0.015em] text-foreground">
            {contact.name}
            {contact.age ? (
              <span className="font-normal text-foreground/75">
                , {contact.age}
              </span>
            ) : null}
          </p>
          <p
            className={cn(
              'mt-0.5 truncate text-[12px]',
              generating ? 'text-primary/70' : 'text-muted-foreground',
            )}
          >
            {status}
          </p>
        </div>
      </div>

      {!contact.isAssistant ? (
        <button
          type="button"
          disabled={generating}
          onClick={() => onSwitchMode(nextMode)}
          aria-label={`当前${chatModeLabel(mode)}模式，点击切换到${chatModeLabel(nextMode)}模式`}
          title={`切换到${chatModeLabel(nextMode)}模式`}
          className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-secondary px-3 text-[12.5px] font-medium text-foreground/85 transition-all active:scale-95 disabled:opacity-45"
        >
          <ModeIcon className="size-[14px] stroke-[1.9]" />
          {chatModeLabel(mode)}
        </button>
      ) : null}

      <button
        type="button"
        aria-label="更多"
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors active:bg-secondary active:text-foreground"
      >
        <MoreHorizontal className="size-5 stroke-[1.8]" />
      </button>
    </header>
  )
}
