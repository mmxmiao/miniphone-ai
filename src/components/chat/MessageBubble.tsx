import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  Clapperboard,
  MapPin,
  MoreHorizontal,
  Pencil,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { memo, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { splitBubbles } from '@/lib/chat/text'
import { getImageObjectUrl, revokeObjectUrl } from '@/lib/db'
import { cn } from '@/lib/utils'
import { userProfileAsContact, type UserProfile } from '@/lib/user/profile'
import type { CharacterDraft, ChatMessage, Contact } from '@/types/chat'

export type DraftAction = 'modify' | 'create' | 'enter-im' | 'enter-scene'

type MessageBubbleProps = {
  message: ChatMessage
  contact: Contact
  userProfile: UserProfile
  isLatestAssistant?: boolean
  isFreshDraft?: boolean
  generating?: boolean
  onRetry?: (messageId: string) => void
  onDraftAction?: (messageId: string, draft: CharacterDraft, action: DraftAction) => void
  onOpenMenu?: (message: ChatMessage, mode?: 'menu' | 'edit') => void
  onRegenerate?: (messageId: string) => void
}

const AI_BUBBLE =
  'max-w-[min(100%,19.5rem)] rounded-[22px] bg-secondary/92 text-foreground backdrop-blur-xs'
const USER_BUBBLE =
  'max-w-[min(100%,19.5rem)] rounded-[22px] rounded-br-[6px] bg-[var(--user-bubble)] text-[var(--user-bubble-foreground)]'
const BUBBLE_BASE =
  'min-w-0 overflow-hidden text-[length:var(--chat-font-size)] leading-[1.58] tracking-[-0.005em] break-words'

function useMessageImage(imageId: string | undefined) {
  const [url, setUrl] = useState<string | undefined>(undefined)

  useEffect(() => {
    if (!imageId) return
    let active = true
    let createdUrl: string | undefined

    getImageObjectUrl(imageId)
      .then((next) => {
        if (!active) {
          if (next) revokeObjectUrl(next)
          return
        }
        createdUrl = next
        setUrl(next)
      })
      .catch(() => undefined)

    return () => {
      active = false
      if (createdUrl) revokeObjectUrl(createdUrl)
    }
  }, [imageId])

  return imageId ? url : undefined
}

function TypingDots({ label = '对方正在输入' }: { label?: string }) {
  return (
    <span className="flex items-center gap-1 py-1.5" aria-label={label}>
      {[0, 0.18, 0.36].map((delay) => (
        <span
          key={delay}
          className="animate-typing-dot size-1.5 rounded-full bg-current"
          style={{ animationDelay: `${delay}s` }}
        />
      ))}
    </span>
  )
}

function StreamingCaret() {
  return (
    <span className="ml-1 inline-block size-1.5 animate-pulse rounded-full bg-current align-middle opacity-65" />
  )
}

/** 线上 / 线下模式切换分隔条 */
function ModeDivider({ message }: { message: ChatMessage }) {
  return (
    <div className="flex items-center gap-3 py-1.5" role="separator">
      <span className="h-px flex-1 bg-border/80" />
      <span className="text-[11.5px] font-medium tracking-wide text-muted-foreground/80">
        {message.content}
      </span>
      <span className="h-px flex-1 bg-border/80" />
    </div>
  )
}

/** 剧情模式下角色的叙述：无气泡、无头像，像小说旁白 */
function SceneNarration({ message }: { message: ChatMessage }) {
  const streaming = message.status === 'streaming'
  const hasText = message.content.length > 0

  return (
    <div className="w-full px-1">
      {streaming && !hasText ? (
        <div className="text-muted-foreground">
          <TypingDots label="剧情生成中" />
        </div>
      ) : (
        <p className="text-[length:var(--chat-font-size)] leading-[1.85] break-words whitespace-pre-wrap text-foreground/88">
          {message.content}
          {streaming ? <StreamingCaret /> : null}
        </p>
      )}
    </div>
  )
}

function AssistantRow({
  contact,
  children,
  showAvatar,
}: {
  contact: Contact
  children: React.ReactNode
  showAvatar: boolean
}) {
  return (
    <div className="flex w-full items-start gap-2.5 pr-[46px]">
      {showAvatar ? (
        <ContactAvatar contact={contact} size="xs" className="mt-0.5 shrink-0" />
      ) : (
        <span aria-hidden className="size-9 shrink-0" />
      )}
      <div className="flex min-w-0 flex-1 justify-start">{children}</div>
    </div>
  )
}

/** 长按/右键交互挂钩：移动端长按 380ms、桌面端右键触发消息操作菜单 */
function useMessageMenuGesture(
  enabled: boolean,
  onTrigger: () => void,
) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const originRef = useRef<{ x: number; y: number } | null>(null)

  const clear = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    originRef.current = null
  }

  useEffect(() => clear, [])

  if (!enabled) return {}

  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return
      originRef.current = { x: e.clientX, y: e.clientY }
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        onTrigger()
      }, 380)
    },
    onPointerMove: (e: React.PointerEvent) => {
      const origin = originRef.current
      if (!origin || !timerRef.current) return
      if (
        Math.abs(e.clientX - origin.x) > 8 ||
        Math.abs(e.clientY - origin.y) > 8
      ) {
        clear()
      }
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault()
      clear()
      onTrigger()
    },
  }
}

/** 线上模式「打了一半又删掉」的未发出心声：刚生成时短暂闪现，随后收起成可点击偷看的香槟胶囊 */
function UnsentDraftPeek({
  draft,
  isFresh,
  streaming,
}: {
  draft: string
  isFresh: boolean
  streaming: boolean
}) {
  const [phase, setPhase] = useState<'flash' | 'collapsed' | 'expanded'>(() =>
    isFresh ? 'flash' : 'collapsed',
  )

  useEffect(() => {
    if (phase !== 'flash' || streaming) return
    const timer = setTimeout(() => {
      setPhase('collapsed')
    }, 2200)
    return () => clearTimeout(timer)
  }, [phase, streaming])

  const open = phase === 'flash' || phase === 'expanded'

  return (
    <div className="pl-[46px] pr-[46px]">
      {open ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setPhase('collapsed')
          }}
          className="animate-draft-fade inline-flex max-w-full flex-col items-start gap-0.5 rounded-2xl border border-[var(--match-ring)]/55 bg-badge-soft/75 px-3 py-1.5 text-left transition-opacity active:opacity-80"
        >
          <span className="flex items-center gap-1 text-[11px] font-medium text-badge-soft-fg/85">
            <Sparkles className="size-3 text-[var(--champagne-icon)]" />
            {phase === 'flash' ? '打了一半又删掉…' : '未发出的心声'}
          </span>
          <span className="text-[12.5px] leading-snug text-badge-soft-fg italic line-through decoration-badge-soft-fg/45">
            {draft}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setPhase('expanded')
          }}
          className="inline-flex items-center gap-1 rounded-full bg-badge-soft/70 px-2.5 py-0.5 text-[11.5px] font-medium text-badge-soft-fg/90 transition-colors hover:bg-badge-soft active:scale-95"
        >
          <Sparkles className="size-3 text-[var(--champagne-icon)]" />
          删掉了一句
        </button>
      )}
    </div>
  )
}

/** 线上模式下角色的回复：按空行拆成多个气泡 */
function ImAssistantMessage({
  message,
  contact,
  isFreshDraft = false,
}: {
  message: ChatMessage
  contact: Contact
  isFreshDraft?: boolean
}) {
  const streaming = message.status === 'streaming'
  const bubbles = splitBubbles(message.content)
  const draft = message.unsentDraft

  if (bubbles.length === 0) {
    return (
      <div className="flex w-full flex-col gap-1.5">
        {draft ? (
          <UnsentDraftPeek draft={draft} isFresh={isFreshDraft} streaming={streaming} />
        ) : null}
        <AssistantRow contact={contact} showAvatar>
          <div className={cn(BUBBLE_BASE, AI_BUBBLE, 'rounded-bl-[6px] px-4 py-2.5')}>
            <TypingDots />
          </div>
        </AssistantRow>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col gap-1.5">
      {draft ? (
        <UnsentDraftPeek draft={draft} isFresh={isFreshDraft} streaming={streaming} />
      ) : null}
      {bubbles.map((text, index) => {
        const isFirst = index === 0
        const isLast = index === bubbles.length - 1
        return (
          <AssistantRow key={index} contact={contact} showAvatar={isFirst}>
            <div
              className={cn(
                BUBBLE_BASE,
                AI_BUBBLE,
                'px-4 py-2.5',
                isLast ? 'rounded-bl-[6px]' : 'rounded-bl-[22px]',
              )}
            >
              <p className="whitespace-pre-wrap">
                {text}
                {streaming && isLast ? <StreamingCaret /> : null}
              </p>
            </div>
          </AssistantRow>
        )
      })}
    </div>
  )
}

function DraftBlock({ label, text }: { label: string; text: string }) {
  if (!text.trim()) return null
  return (
    <div className="space-y-0.5">
      <span className="block text-[11.5px] font-medium text-muted-foreground">
        {label}
      </span>
      <p className="text-[13px] leading-[1.55] break-words whitespace-pre-wrap text-foreground/85">
        {text}
      </p>
    </div>
  )
}

/** 小助手交付的角色草稿卡片 */
function CharacterDraftBubble({
  message,
  contact,
  onDraftAction,
}: {
  message: ChatMessage
  contact: Contact
  onDraftAction?: (messageId: string, draft: CharacterDraft, action: DraftAction) => void
}) {
  const draft = message.characterDraft
  if (!draft) return <ImAssistantMessage message={message} contact={contact} />

  const created = draft.status === 'created' && Boolean(draft.contactId)
  const hasIntro = message.content.trim().length > 0
  const previewContact: Contact = {
    id: draft.contactId ?? 'draft-preview',
    name: draft.name,
    subtitle: draft.subtitle,
    bio: draft.bio,
    palette: draft.palette,
  }

  return (
    <div className="flex w-full flex-col gap-2">
      {hasIntro ? (
        <AssistantRow contact={contact} showAvatar>
          <div className={cn(BUBBLE_BASE, AI_BUBBLE, 'rounded-bl-[6px] px-4 py-2.5')}>
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>
        </AssistantRow>
      ) : null}

      <AssistantRow contact={contact} showAvatar={!hasIntro}>
        <article className="min-w-0 flex-1 max-w-[min(100%,22rem)] overflow-hidden rounded-[22px] border border-border/90 bg-background p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          {/* 角色头 */}
          <div className="flex items-center gap-3">
            <ContactAvatar contact={previewContact} size="sm" />
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[15.5px] font-semibold text-foreground">
                {draft.name}
              </h3>
              <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                {draft.subtitle}
              </p>
            </div>
            <span
              className={cn(
                'flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium',
                created
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                  : 'bg-secondary text-muted-foreground',
              )}
            >
              {created ? <Check className="size-3 stroke-[2.4]" /> : null}
              {created ? '已创建' : '待确认'}
            </span>
          </div>

          {/* 开场预览 */}
          <div className="mt-3 space-y-2.5 rounded-2xl bg-secondary/65 p-3">
            <DraftBlock label="线上开场" text={draft.greeting} />
            {draft.greetingScene && draft.greetingScene !== draft.greeting ? (
              <DraftBlock label="线下开场" text={draft.greetingScene} />
            ) : null}
          </div>

          {/* 完整人设折叠区 */}
          <details className="group mt-3">
            <summary className="flex cursor-pointer list-none items-center justify-between text-[12.5px] font-medium text-muted-foreground select-none">
              <span>查看完整角色设定</span>
              <ChevronDown className="size-4 transition-transform duration-150 group-open:rotate-180" />
            </summary>
            <div className="mt-2.5 space-y-2.5 border-t border-border/70 pt-2.5">
              <DraftBlock label="共用人设" text={draft.characterPrompt} />
              <DraftBlock label="线上口吻" text={draft.imPrompt} />
              <DraftBlock label="线下剧情" text={draft.scenePrompt} />
            </div>
          </details>

          {/* 动作按钮 */}
          <div className="mt-3.5 flex flex-wrap gap-2">
            {created ? (
              <>
                <button
                  type="button"
                  onClick={() => onDraftAction?.(message.id, draft, 'enter-im')}
                  className="flex-1 rounded-full bg-[var(--user-bubble)] px-3.5 py-2 text-[13px] font-medium text-[var(--user-bubble-foreground)] transition-transform active:scale-95"
                >
                  线上聊天
                </button>
                <button
                  type="button"
                  onClick={() => onDraftAction?.(message.id, draft, 'enter-scene')}
                  className="flex-1 rounded-full bg-secondary px-3.5 py-2 text-[13px] font-medium text-foreground transition-transform active:scale-95"
                >
                  剧情开聊
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onDraftAction?.(message.id, draft, 'modify')}
                  className="rounded-full bg-secondary px-3.5 py-1.5 text-[13px] font-medium text-foreground/85 transition-transform active:scale-95"
                >
                  继续修改
                </button>
                <button
                  type="button"
                  onClick={() => onDraftAction?.(message.id, draft, 'create')}
                  className="rounded-full bg-secondary px-3.5 py-1.5 text-[13px] font-medium text-foreground transition-transform active:scale-95"
                >
                  创建角色
                </button>
                <button
                  type="button"
                  onClick={() => onDraftAction?.(message.id, draft, 'enter-im')}
                  className="rounded-full bg-[var(--user-bubble)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--user-bubble-foreground)] transition-transform active:scale-95"
                >
                  线上开聊
                </button>
                <button
                  type="button"
                  onClick={() => onDraftAction?.(message.id, draft, 'enter-scene')}
                  className="rounded-full bg-[var(--user-bubble)]/90 px-3.5 py-1.5 text-[13px] font-medium text-[var(--user-bubble-foreground)] transition-transform active:scale-95"
                >
                  剧情开聊
                </button>
              </>
            )}
          </div>
        </article>
      </AssistantRow>
    </div>
  )
}

/** 小助手完成人设调教或导演新剧情后的直达行动卡片 */
function AssistantActionBubble({
  message,
  contact,
}: {
  message: ChatMessage
  contact: Contact
}) {
  const navigate = useNavigate()
  const action = message.assistantAction
  if (!action) return <ImAssistantMessage message={message} contact={contact} />

  const isScene = action.type === 'scene_launched'
  const hasIntro = message.content.trim().length > 0

  return (
    <div className="flex w-full flex-col gap-2">
      {hasIntro ? (
        <AssistantRow contact={contact} showAvatar>
          <div className={cn(BUBBLE_BASE, AI_BUBBLE, 'rounded-bl-[6px] px-4 py-2.5')}>
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>
        </AssistantRow>
      ) : null}

      <AssistantRow contact={contact} showAvatar={!hasIntro}>
        <article className="min-w-0 flex-1 max-w-[min(100%,22rem)] overflow-hidden rounded-[22px] border border-border/90 bg-background p-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-badge-soft px-2.5 py-1 text-[11.5px] font-medium text-badge-soft-fg">
              {isScene ? (
                <Clapperboard className="size-3.5 text-[var(--champagne-icon)]" />
              ) : (
                <SlidersHorizontal className="size-3.5 text-[var(--champagne-icon)]" />
              )}
              {isScene ? '剧本已就位' : '人设已调教'}
            </span>
            {action.location ? (
              <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11.5px] text-muted-foreground">
                <MapPin className="size-3 shrink-0 text-[var(--champagne-icon)]" />
                <span className="truncate">{action.location}</span>
              </span>
            ) : null}
          </div>

          <h3 className="mt-2.5 text-[15.5px] font-semibold text-foreground">
            {action.title}
          </h3>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
            {action.summary}
          </p>

          {action.preview ? (
            <p className="mt-2.5 rounded-2xl bg-secondary/65 px-3.5 py-2.5 text-[13px] leading-[1.65] text-foreground/85">
              {action.preview}
              {action.preview.length >= 96 ? '…' : ''}
            </p>
          ) : null}

          <div className="mt-3.5 flex gap-2">
            <button
              type="button"
              onClick={() => navigate(`/chat/${action.contactId}`)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--user-bubble)] px-3.5 py-2 text-[13px] font-medium text-[var(--user-bubble-foreground)] transition-transform active:scale-95"
            >
              {isScene ? <BookOpen className="size-3.5 stroke-[2]" /> : null}
              {isScene
                ? `推门去找 ${action.contactName}`
                : `去和 ${action.contactName} 聊聊`}
            </button>
            {!isScene ? (
              <button
                type="button"
                onClick={() => navigate(`/chat/${action.contactId}/info`)}
                className="rounded-full bg-secondary px-3.5 py-2 text-[13px] font-medium text-foreground transition-transform active:scale-95"
              >
                看资料
              </button>
            ) : null}
          </div>
        </article>
      </AssistantRow>
    </div>
  )
}

function ErrorMessage({
  message,
  contact,
  onRetry,
}: {
  message: ChatMessage
  contact: Contact
  onRetry?: (messageId: string) => void
}) {
  const navigate = useNavigate()
  const needsSetup = message.errorCode === 'not_configured'
  const partial = message.content.trim()

  return (
    <AssistantRow contact={contact} showAvatar>
      <div
        className={cn(
          BUBBLE_BASE,
          'max-w-[min(100%,21rem)] rounded-[22px] rounded-bl-[6px] border border-destructive/25 bg-destructive/[0.06] px-4 py-2.5',
        )}
      >
        {partial ? (
          <p className="mb-2 whitespace-pre-wrap text-foreground/85">{partial}</p>
        ) : null}
        <p className="flex items-start gap-1.5 text-[13.5px] leading-[1.5] text-destructive">
          <AlertCircle className="mt-0.5 size-[15px] shrink-0 stroke-[2]" />
          <span className="min-w-0">{message.errorMessage ?? '发送失败'}</span>
        </p>
        <div className="mt-2.5 flex items-center gap-2">
          {needsSetup ? (
            <button
              type="button"
              onClick={() => navigate('/settings/api')}
              className="rounded-full bg-[var(--user-bubble)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--user-bubble-foreground)] transition-transform active:scale-95"
            >
              去设置
            </button>
          ) : null}
          {onRetry ? (
            <button
              type="button"
              onClick={() => onRetry(message.id)}
              className="flex items-center gap-1 rounded-full bg-background px-3.5 py-1.5 text-[13px] font-medium text-foreground shadow-xs transition-transform active:scale-95"
            >
              <RotateCw className="size-3.5 stroke-[2]" />
              重试
            </button>
          ) : null}
        </div>
      </div>
    </AssistantRow>
  )
}

function UserMessage({
  message,
  userProfile,
}: {
  message: ChatMessage
  userProfile: UserProfile
}) {
  const imageUrl = useMessageImage(message.imageId)
  const hasText = message.content.length > 0
  const isImage = message.kind === 'image'
  const userContact = userProfileAsContact(userProfile)

  return (
    <div className="flex w-full items-start justify-end gap-2.5 pl-[46px]">
      <div className="flex min-w-0 flex-1 justify-end">
        <div
          className={cn(
            BUBBLE_BASE,
            USER_BUBBLE,
            isImage && !hasText ? 'p-1.5' : 'px-4 py-2.5',
          )}
        >
          {isImage ? (
            imageUrl ? (
              <img
                src={imageUrl}
                alt="聊天图片"
                className={cn(
                  'max-h-64 w-full rounded-[16px] object-cover',
                  hasText && 'mb-2',
                )}
              />
            ) : (
              <span className="block h-32 w-44 animate-pulse rounded-[16px] bg-foreground/10" />
            )
          ) : null}
          {hasText ? <p className="whitespace-pre-wrap">{message.content}</p> : null}
        </div>
      </div>
      <ContactAvatar contact={userContact} size="xs" className="mt-0.5 shrink-0" />
    </div>
  )
}

function MessageBubbleImpl({
  message,
  contact,
  userProfile,
  isLatestAssistant = false,
  isFreshDraft = false,
  generating = false,
  onRetry,
  onDraftAction,
  onOpenMenu,
  onRegenerate,
}: MessageBubbleProps) {
  const menuEnabled =
    Boolean(onOpenMenu) &&
    message.kind !== 'modeSwitch' &&
    message.status !== 'streaming' &&
    message.status !== 'error'

  const gesture = useMessageMenuGesture(menuEnabled, () => {
    onOpenMenu?.(message, 'menu')
  })

  if (message.kind === 'modeSwitch') return <ModeDivider message={message} />
  if (message.status === 'error') {
    return <ErrorMessage message={message} contact={contact} onRetry={onRetry} />
  }

  const showQuickBar =
    isLatestAssistant &&
    menuEnabled &&
    !generating &&
    message.kind === 'text'

  let body: React.ReactNode
  if (message.role === 'user') {
    body = <UserMessage message={message} userProfile={userProfile} />
  } else if (message.kind === 'characterDraft') {
    body = (
      <CharacterDraftBubble
        message={message}
        contact={contact}
        onDraftAction={onDraftAction}
      />
    )
  } else if (message.kind === 'assistantAction') {
    body = <AssistantActionBubble message={message} contact={contact} />
  } else if (message.channel === 'scene') {
    body = <SceneNarration message={message} />
  } else {
    body = (
      <ImAssistantMessage
        message={message}
        contact={contact}
        isFreshDraft={isFreshDraft}
      />
    )
  }

  return (
    <div
      className="group relative flex w-full flex-col gap-1 select-text"
      {...gesture}
    >
      {body}

      {/* 最新一条 AI 回复下方的极简快捷操作栏，降低发现门槛 */}
      {showQuickBar ? (
        <div
          className={cn(
            'flex items-center gap-1 pt-0.5 text-muted-foreground/75',
            message.channel === 'scene' ? 'px-1' : 'pl-[46px]',
          )}
        >
          {onRegenerate ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onRegenerate(message.id)
              }}
              aria-label="重生成回复"
              title="重生成回复"
              className="flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-medium transition-colors hover:bg-secondary hover:text-foreground active:scale-95"
            >
              <RotateCw className="size-3 stroke-[2]" />
              重生成
            </button>
          ) : null}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onOpenMenu?.(message, 'edit')
            }}
            aria-label="编辑回复"
            title="编辑回复"
            className="flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-medium transition-colors hover:bg-secondary hover:text-foreground active:scale-95"
          >
            <Pencil className="size-3 stroke-[2]" />
            编辑
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onOpenMenu?.(message, 'menu')
            }}
            aria-label="更多操作"
            title="更多操作"
            className="flex size-6 items-center justify-center rounded-full transition-colors hover:bg-secondary hover:text-foreground active:scale-95"
          >
            <MoreHorizontal className="size-3.5 stroke-[2]" />
          </button>
        </div>
      ) : menuEnabled ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onOpenMenu?.(message, 'menu')
          }}
          aria-label="消息操作"
          className={cn(
            'pointer-events-none absolute top-1 hidden size-7 items-center justify-center rounded-full bg-background/90 text-muted-foreground opacity-0 shadow-xs ring-1 ring-border/70 transition-opacity sm:flex sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 hover:text-foreground',
            message.role === 'user' ? 'left-1' : 'right-1',
          )}
        >
          <MoreHorizontal className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}

export const MessageBubble = memo(MessageBubbleImpl)
