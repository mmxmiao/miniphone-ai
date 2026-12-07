import { ChevronLeft, MoreHorizontal } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import type { Contact } from '@/types/chat'

type ChatHeaderProps = {
  contact: Contact
}

export function ChatHeader({ contact }: ChatHeaderProps) {
  const navigate = useNavigate()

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
          <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
            {contact.subtitle}
          </p>
        </div>
      </div>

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