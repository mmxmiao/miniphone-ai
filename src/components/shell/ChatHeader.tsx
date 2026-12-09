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
  onOpenInfo?: () => void
}

export function ChatHeader({
  contact,
  mode,
  generating,
  onSwitchMode,
  onOpenInfo,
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
      className="pointer-events-none absolute inset-x-0 top-0 z-10 px-3 pb-3"
      style={
        {
          '--header-pad-top': 'max(0.7rem, var(--safe-top))',
          paddingTop: 'var(--header-pad-top)',
        } as React.CSSProperties
      }
    >
      {/* 渐进模糊 + 上实下虚遮挡层：严格控制在顶部栏自身区域内完成虚化，不向内容区延伸 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
      >
        {/* 轻模糊层（头部下缘过渡至底边消散） */}
        <div
          className="absolute inset-0 backdrop-blur-[3px]"
          style={{
            maskImage:
              'linear-gradient(to bottom, black 0px, black calc(var(--header-pad-top) + 32px), transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 0px, black calc(var(--header-pad-top) + 32px), transparent 100%)',
          }}
        />
        {/* 强模糊层（集中在顶部安全区至头部上半段） */}
        <div
          className="absolute inset-0 backdrop-blur-[8px]"
          style={{
            maskImage:
              'linear-gradient(to bottom, black 0px, black calc(var(--header-pad-top) + 20px), transparent calc(var(--header-pad-top) + 40px))',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 0px, black calc(var(--header-pad-top) + 20px), transparent calc(var(--header-pad-top) + 40px))',
          }}
        />
        {/* 背景色上实下虚渐变层（上方实底，在顶部栏底边完全透明） */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to bottom, var(--background) 0px, var(--background) calc(var(--header-pad-top) + 18px), color-mix(in srgb, var(--background) 78%, transparent) calc(var(--header-pad-top) + 30px), color-mix(in srgb, var(--background) 30%, transparent) calc(var(--header-pad-top) + 42px), transparent 100%)',
          }}
        />
      </div>

      <div className="pointer-events-auto relative flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="返回"
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground transition-colors active:bg-secondary"
        >
          <ChevronLeft className="size-[22px] stroke-[1.9]" />
        </button>

        <button
          type="button"
          onClick={onOpenInfo}
          className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity active:opacity-75"
        >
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
        </button>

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
          onClick={onOpenInfo}
          aria-label="角色资料与设置"
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors active:bg-secondary active:text-foreground"
        >
          <MoreHorizontal className="size-5 stroke-[1.8]" />
        </button>
      </div>
    </header>
  )
}
