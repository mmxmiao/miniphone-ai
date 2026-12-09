import {
  ArrowUp,
  ChevronLeft,
  FastForward,
  Image,
  Plus,
  Smile,
  Square,
  UserRound,
} from 'lucide-react'
import { useEffect, useImperativeHandle, useRef, useState } from 'react'

import { useAppViewport } from '@/components/shell/AppViewport'
import { saveImageBlob } from '@/lib/db'
import { cn } from '@/lib/utils'

export type ChatComposerHandle = {
  fillText: (value: string) => void
  closePanel: () => void
}

type PanelMode = 'closed' | 'actions' | 'emoji'

const QUICK_EMOJIS = [
  '😊',
  '🥹',
  '😂',
  '🥰',
  '😳',
  '😉',
  '🥺',
  '😭',
  '😤',
  '🤔',
  '😴',
  '🤗',
  '❤️',
  '✨',
  '🌙',
  '🌸',
  '☕',
  '🍰',
  '👍',
  '🙏',
  '👏',
  '🫶',
  '🔥',
  '💫',
] as const

type ChatComposerProps = {
  onSend: (payload: { content?: string; imageId?: string }) => void
  onContinue?: () => void
  /** AI 正在生成：禁止再次发送，右侧显示停止按钮 */
  generating?: boolean
  onStop?: () => void
  /** 隐藏右侧快进剧情按钮（如小助手会话） */
  hideContinue?: boolean
  placeholder?: string
  composerRef?: React.Ref<ChatComposerHandle>
  disabled?: boolean
  onPanelOpenChange?: (open: boolean) => void
  onOpenCharacter?: () => void
}

export function ChatComposer({
  onSend,
  onContinue,
  generating = false,
  onStop,
  hideContinue = false,
  placeholder = '发消息…',
  composerRef,
  disabled,
  onPanelOpenChange,
  onOpenCharacter,
}: ChatComposerProps) {
  const [text, setText] = useState('')
  const [isFocused, setIsFocused] = useState(false)
  const [panel, setPanel] = useState<PanelMode>('closed')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const viewport = useAppViewport()

  const panelOpen = panel !== 'closed'

  useEffect(() => {
    onPanelOpenChange?.(panelOpen)
  }, [panelOpen, onPanelOpenChange])

  useImperativeHandle(
    composerRef,
    () => ({
      fillText(value: string) {
        setText(value)
        setPanel('closed')
        requestAnimationFrame(() => {
          const el = textareaRef.current
          if (!el) return
          el.focus({ preventScroll: true })
          el.setSelectionRange(value.length, value.length)
        })
      },
      closePanel() {
        setPanel('closed')
      },
    }),
    [],
  )

  const hasText = text.trim().length > 0
  const isComposing = isFocused || hasText
  const canSend = hasText && !disabled && !generating

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`
    viewport?.syncViewport()
  }, [text, viewport])

  function handleSend() {
    if (!canSend) return
    onSend({ content: text })
    setText('')
    setPanel('closed')
  }

  function togglePanel() {
    if (disabled) return
    if (panelOpen) {
      setPanel('closed')
      return
    }
    textareaRef.current?.blur()
    setPanel('actions')
  }

  function insertEmoji(emoji: string) {
    const el = textareaRef.current
    if (!el) {
      setText((prev) => prev + emoji)
      return
    }
    const start = el.selectionStart ?? text.length
    const end = el.selectionEnd ?? text.length
    const next = text.slice(0, start) + emoji + text.slice(end)
    setText(next)
    requestAnimationFrame(() => {
      const pos = start + emoji.length
      el.setSelectionRange(pos, pos)
    })
  }

  function insertParentheses() {
    const el = textareaRef.current
    if (!el) {
      setText((prev) => `${prev}()`)
      return
    }
    setPanel('closed')
    const start = el.selectionStart ?? text.length
    const end = el.selectionEnd ?? text.length
    const selected = text.slice(start, end)
    const next = `${text.slice(0, start)}(${selected})${text.slice(end)}`
    const cursor = start + 1 + selected.length
    // 必须在点击同步回调内立即 focus，移动端浏览器才会可靠弹出软键盘
    el.focus({ preventScroll: true })
    setText(next)
    requestAnimationFrame(() => {
      el.setSelectionRange(cursor, cursor)
    })
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/') || generating) return
    setPanel('closed')
    try {
      const record = await saveImageBlob(file, { name: file.name })
      onSend({ imageId: record.id })
    } catch (error) {
      console.error('[miniphone-ai] 保存图片失败', error)
    }
  }

  const rowPadBottom = panelOpen ? '12px' : 'var(--composer-pad-bottom)'

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* 单行输入主栏：始终保持一致的渐进虚化，仅覆盖输入框下方至输入框顶边 */}
      <div
        className="relative px-4"
        style={
          {
            '--row-pad': rowPadBottom,
            paddingBottom: 'var(--row-pad)',
          } as React.CSSProperties
        }
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10"
          style={{ height: 'calc(var(--row-pad) + 40px)' }}
        >
          {/* 轻模糊层（输入框中段过渡至顶部消散） */}
          <div
            className="absolute inset-0 backdrop-blur-[3px]"
            style={{
              maskImage:
                'linear-gradient(to top, black 0px, black calc(var(--row-pad) + 14px), transparent calc(var(--row-pad) + 38px))',
              WebkitMaskImage:
                'linear-gradient(to top, black 0px, black calc(var(--row-pad) + 14px), transparent calc(var(--row-pad) + 38px))',
            }}
          />
          {/* 强模糊层（主要集中在输入框下方至下半段） */}
          <div
            className="absolute inset-0 backdrop-blur-[8px]"
            style={{
              maskImage:
                'linear-gradient(to top, black 0px, black var(--row-pad), transparent calc(var(--row-pad) + 24px))',
              WebkitMaskImage:
                'linear-gradient(to top, black 0px, black var(--row-pad), transparent calc(var(--row-pad) + 24px))',
            }}
          />
          {/* 背景色实到虚渐变层 */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to top, var(--background) 0px, var(--background) var(--row-pad), color-mix(in srgb, var(--background) 78%, transparent) calc(var(--row-pad) + 12px), color-mix(in srgb, var(--background) 32%, transparent) calc(var(--row-pad) + 22px), transparent calc(var(--row-pad) + 38px))',
            }}
          />
        </div>

        <div className="pointer-events-auto relative flex items-end">
        {/* 胶囊输入框主体 */}
        <div className="flex min-h-[40px] min-w-0 flex-1 items-end gap-1.5 rounded-[20px] bg-[color-mix(in_srgb,var(--secondary)_87%,var(--foreground)_9%)] py-1 pr-1.5 pl-1 shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-all duration-200 ease-out">
          {/* 左侧内嵌 + / × 圆形按钮：底色保持不变，展开时仅图标变为香槟色并旋转 45° */}
          <button
            type="button"
            disabled={disabled}
            onPointerDown={(e) => e.preventDefault()}
            onClick={togglePanel}
            aria-label={panelOpen ? '关闭更多功能' : '展开更多功能'}
            aria-expanded={panelOpen}
            className={cn(
              'mb-px flex size-8 shrink-0 items-center justify-center rounded-full bg-background/90 shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-all duration-200 hover:bg-background active:scale-95 disabled:opacity-40',
              panelOpen
                ? 'text-[var(--champagne-icon)]'
                : 'text-foreground/80 hover:text-foreground',
            )}
          >
            <Plus
              className={cn(
                'size-[18px] stroke-[2.25] transition-transform duration-200 ease-out',
                panelOpen && 'rotate-45',
              )}
            />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            enterKeyHint="send"
            value={text}
            placeholder={placeholder}
            disabled={disabled}
            onPointerDown={(e) => {
              const el = textareaRef.current
              if (!el || document.activeElement === el) return
              // 阻止浏览器默认聚焦滚动，避免软键盘弹起瞬间整页跳动
              e.preventDefault()
              el.focus({ preventScroll: true })
            }}
            onFocus={() => {
              setIsFocused(true)
              setPanel('closed')
              viewport?.trackViewport(400)
            }}
            onBlur={() => {
              setIsFocused(false)
              viewport?.trackViewport(320)
            }}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                e.keyCode !== 229
              ) {
                e.preventDefault()
                handleSend()
              }
            }}
            className="max-h-28 min-h-[30px] w-full flex-1 resize-none bg-transparent py-1 pl-0.5 text-[15px] leading-snug text-foreground outline-none ring-0 placeholder:text-muted-foreground/80 focus:outline-none focus-visible:outline-none focus-visible:ring-0"
          />

          {/* 输入框右侧内嵌操作区 */}
          <div className="mb-px flex shrink-0 items-center gap-1">
            {generating ? (
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => onStop?.()}
                aria-label="停止生成"
                title="停止生成"
                className="flex size-8 items-center justify-center rounded-full bg-[var(--user-bubble)] text-[var(--user-bubble-foreground)] transition-all duration-200 active:scale-95"
              >
                <Square className="size-3.5 fill-current stroke-[2]" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={disabled}
                  onPointerDown={(e) => {
                    if (isFocused) e.preventDefault()
                  }}
                  onClick={insertParentheses}
                  aria-label="插入括号"
                  title="插入括号"
                  className={cn(
                    'flex h-8 min-w-8 items-center justify-center rounded-full px-1 text-[14.5px] font-medium tracking-[0.06em] text-foreground/70 transition-colors hover:text-foreground active:scale-95 disabled:opacity-40',
                    isComposing ? 'mr-0.5' : 'mr-1.5',
                  )}
                >
                  ( )
                </button>
                {isComposing ? (
                  <button
                    type="button"
                    disabled={!canSend}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={handleSend}
                    aria-label="发送"
                    className={cn(
                      'flex size-8 items-center justify-center rounded-full transition-all duration-200 active:scale-95',
                      canSend
                        ? 'bg-[var(--user-bubble)] text-[var(--user-bubble-foreground)] shadow-xs'
                        : 'bg-foreground/12 text-muted-foreground/55',
                    )}
                  >
                    <ArrowUp className="size-[18px] stroke-[2.4]" />
                  </button>
                ) : null}
              </>
            )}
          </div>
        </div>

        {/* 右侧独立快进剧情按钮：调用输入框时平滑收起消失，输入框拉长 */}
        {!hideContinue ? (
          <div
            className={cn(
              'shrink-0 overflow-hidden transition-all duration-200 ease-out',
              isComposing
                ? 'pointer-events-none ml-0 w-0 scale-75 opacity-0'
                : 'ml-2.5 w-[40px] scale-100 opacity-100',
            )}
          >
            <button
              type="button"
              disabled={disabled || generating || isComposing}
              tabIndex={isComposing ? -1 : 0}
              onClick={() => onContinue?.()}
              aria-label="快进剧情"
              title="快进剧情"
              className="flex size-[40px] items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--secondary)_87%,var(--foreground)_9%)] text-foreground/85 shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:text-foreground active:scale-95 disabled:opacity-40"
            >
              <FastForward className="size-[20px] translate-x-[1.5px] stroke-[1.85]" />
            </button>
          </div>
        ) : null}
        </div>
      </div>

      {/* 下方展开的功能抽屉区域（自身实底，无缝衔接输入主栏底边） */}
      <div
        aria-hidden={!panelOpen}
        className={cn(
          'grid bg-background transition-[grid-template-rows,opacity] duration-200 ease-out',
          panelOpen
            ? 'pointer-events-auto grid-rows-[1fr] opacity-100'
            : 'pointer-events-none grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          <div
            className="h-[200px] border-t border-border/70 px-5 pt-5"
            style={{ paddingBottom: 'var(--composer-pad-bottom)' }}
          >
            {panel === 'emoji' ? (
              <div className="flex h-full flex-col">
                <div className="mb-2.5 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setPanel('actions')}
                    className="flex items-center gap-0.5 rounded-full py-1 pr-2.5 pl-1 text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground active:bg-secondary"
                  >
                    <ChevronLeft className="size-4 stroke-[2]" />
                    返回
                  </button>
                  <span className="text-[12px] font-medium text-muted-foreground">
                    常用表情
                  </span>
                  <span className="w-12" aria-hidden />
                </div>
                <div className="grid flex-1 grid-cols-6 content-start gap-y-1.5 overflow-y-auto">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => insertEmoji(emoji)}
                      className="flex h-10 items-center justify-center rounded-xl text-[22px] transition-transform active:scale-90 active:bg-secondary"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-x-3 gap-y-5">
                <button
                  type="button"
                  disabled={disabled || generating}
                  onClick={() => fileInputRef.current?.click()}
                  className="group flex flex-col items-center gap-2 disabled:opacity-40"
                >
                  <span className="flex size-[58px] items-center justify-center rounded-[18px] bg-secondary/85 text-foreground/85 transition-all group-active:scale-95 group-active:bg-secondary">
                    <Image className="size-[24px] stroke-[1.7]" />
                  </span>
                  <span className="text-[12px] font-medium text-muted-foreground">
                    图片
                  </span>
                </button>

                <button
                  type="button"
                  disabled={disabled || generating}
                  onClick={() => setPanel('emoji')}
                  className="group flex flex-col items-center gap-2 disabled:opacity-40"
                >
                  <span className="flex size-[58px] items-center justify-center rounded-[18px] bg-secondary/85 text-foreground/85 transition-all group-active:scale-95 group-active:bg-secondary">
                    <Smile className="size-[24px] stroke-[1.7]" />
                  </span>
                  <span className="text-[12px] font-medium text-muted-foreground">
                    表情
                  </span>
                </button>

                {onOpenCharacter ? (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setPanel('closed')
                      onOpenCharacter()
                    }}
                    className="group flex flex-col items-center gap-2 disabled:opacity-40"
                  >
                    <span className="flex size-[58px] items-center justify-center rounded-[18px] bg-secondary/85 text-foreground/85 transition-all group-active:scale-95 group-active:bg-secondary">
                      <UserRound className="size-[24px] stroke-[1.7]" />
                    </span>
                    <span className="text-[12px] font-medium text-muted-foreground">
                      角色
                    </span>
                  </button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
