import { useState } from 'react'

import { cn } from '@/lib/utils'
import type { AvatarPalette, Contact } from '@/types/chat'

const paletteStyles: Record<AvatarPalette, { bg: string; text: string }> = {
  peach: {
    bg: 'from-[#F7E8E6] to-[#EAD1CD]',
    text: 'text-[#7A4F4A]',
  },
  sand: {
    bg: 'from-[#F3EFEA] to-[#E2DBD2]',
    text: 'text-[#5C5349]',
  },
  sage: {
    bg: 'from-[#EAF0EB] to-[#D5E1D7]',
    text: 'text-[#445C49]',
  },
  mist: {
    bg: 'from-[#ECEFF2] to-[#D8DFE6]',
    text: 'text-[#475461]',
  },
  lavender: {
    bg: 'from-[#F0EEF5] to-[#DDD8EA]',
    text: 'text-[#564D6B]',
  },
}

type ContactAvatarProps = {
  contact: Contact
  size?: 'sm' | 'md' | 'lg'
  ring?: 'none' | 'muted' | 'accent'
  showOnline?: boolean
  className?: string
}

const sizeMap = {
  sm: 'size-10 text-sm',
  md: 'size-[54px] text-[16px]',
  lg: 'size-[62px] text-[18px]',
}

export function ContactAvatar({
  contact,
  size = 'md',
  ring = 'none',
  showOnline = false,
  className,
}: ContactAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const style = paletteStyles[contact.palette]
  const showImage = Boolean(contact.avatarUrl && !imgFailed)

  return (
    <div
      className={cn(
        'relative shrink-0 rounded-full',
        ring === 'accent' && 'p-[2.5px] ring-[1.5px] ring-match-ring',
        ring === 'muted' && 'p-[2.5px] ring-[1.5px] ring-border',
        className,
      )}
    >
      <div
        className={cn(
          'relative flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br font-medium select-none',
          style.bg,
          style.text,
          sizeMap[size],
        )}
      >
        {showImage ? (
          <img
            src={contact.avatarUrl}
            alt={contact.name}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="size-full object-cover"
          />
        ) : (
          <span>{contact.name.slice(0, 1)}</span>
        )}
      </div>

      {showOnline && contact.online ? (
        <span
          aria-hidden
          className="absolute right-0.5 bottom-0.5 size-2.5 rounded-full bg-online ring-2 ring-background"
        />
      ) : null}
    </div>
  )
}