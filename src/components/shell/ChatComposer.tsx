import { FastForward, Image, SendHorizontal, Square } from 'lucide-react'
import { useEffect, useImperativeHandle, useRef, useState } from 'react'

import { useAppViewport } from '@/components/shell/AppViewport'
import { saveImageBlob } from '@/lib/db'
import { cn } from '@/lib/utils'

export type ChatComposerHandle = {
  fillText: (value: string) => void
}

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
}: ChatComposerProps) {
  const [text, setText] = useState('')
  const [isFocused, setIsFocused] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const viewport = useAppViewport()

  useImperativeHandle(
    composerRef,
    () => ({
      fillText(value: string) {
        setText(value)
        requestAnimationFrame(() => {
          const el = textareaRef.current
          if (!el) return
          el.focus({ preventScroll: true })
          el.setSelectionRange(value.length, value.length)
        })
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
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/') || generating) return
    try {
      const record = await saveImageBlob(file, { name: file.name })
      onSend({ imageId: record.id })
    } catch (error) {
      console.error('[miniphone-ai] 保存图片失败', error)
    }
  }

  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-4"
      style={{ paddingBottom: 'var(--composer-pad-bottom)' }}
    >
      {/* 渐进模糊 + 下实上虚遮挡层：仅覆盖输入框下方至输入框顶部，到输入框中段开始明显虚化，顶部完全透明 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10"
        style={{ height: 'calc(var(--composer-pad-bottom) + 46px)' }}
      >
        {/* 轻模糊层（输入框中段过渡至顶部消散） */}
        <div
          className="absolute inset-0 backdrop-blur-[3px]"
          style={{
            maskImage:
              'linear-gradient(to top, black 0px, black calc(var(--composer-pad-bottom) + 16px), transparent calc(var(--composer-pad-bottom) + 44px))',
            WebkitMaskImage:
              'linear-gradient(to top, black 0px, black calc(var(--composer-pad-bottom) + 16px), transparent calc(var(--composer-pad-bottom) + 44px))',
          }}
        />
        {/* 强模糊层（主要集中在输入框下方至下半段） */}
        <div
          className="absolute inset-0 backdrop-blur-[8px]"
          style={{
            maskImage:
              'linear-gradient(to top, black 0px, black var(--composer-pad-bottom), transparent calc(var(--composer-pad-bottom) + 28px))',
            WebkitMaskImage:
              'linear-gradient(to top, black 0px, black var(--composer-pad-bottom), transparent calc(var(--composer-pad-bottom) + 28px))',
          }}
        />
        {/* 背景色实到虚渐变层（下方实底，中段半透虚化，接近输入框顶部完全透明） */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, var(--background) 0px, var(--background) var(--composer-pad-bottom), color-mix(in srgb, var(--background) 78%, transparent) calc(var(--composer-pad-bottom) + 14px), color-mix(in srgb, var(--background) 32%, transparent) calc(var(--composer-pad-bottom) + 26px), transparent calc(var(--composer-pad-bottom) + 44px))',
          }}
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="pointer-events-auto flex items-end">
        {/* 胶囊输入框主体 */}
        <div className="flex min-h-[46px] min-w-0 flex-1 items-end gap-1.5 rounded-[24px] bg-[color-mix(in_srgb,var(--secondary)_82%,var(--foreground)_14%)] py-1.5 pr-2 pl-4 shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-all duration-200 ease-out">
          <textarea
            ref={textareaRef}
            rows={1}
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
              viewport?.trackViewport(400)
            }}
            onBlur={() => {
              setIsFocused(false)
              viewport?.trackViewport(320)
            }}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                handleSend()
              }
            }}
            className="max-h-28 min-h-[34px] w-full flex-1 resize-none bg-transparent py-1.5 text-[16px] leading-snug text-foreground outline-none ring-0 placeholder:text-muted-foreground/80 focus:outline-none focus-visible:outline-none focus-visible:ring-0"
          />

          {/* 输入框右侧内嵌操作区 */}
          <div className="mb-0.5 flex shrink-0 items-center gap-1">
            {generating ? (
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => onStop?.()}
                aria-label="停止生成"
                title="停止生成"
                className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground transition-all duration-200 active:scale-95"
              >
                <Square className="size-3 fill-current stroke-[2]" />
              </button>
            ) : isComposing ? (
              <button
                type="button"
                disabled={!canSend}
                onPointerDown={(e) => e.preventDefault()}
                onClick={handleSend}
                aria-label="发送"
                className={cn(
                  'flex size-8 items-center justify-center rounded-full transition-all duration-200 active:scale-95',
                  canSend
                    ? 'bg-background text-foreground shadow-xs'
                    : 'bg-background/60 text-muted-foreground/50',
                )}
              >
                <SendHorizontal className="size-[17px] stroke-[2]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled}
                aria-label="发送图片"
                className="flex size-8 items-center justify-center rounded-full text-foreground/75 transition-colors hover:text-foreground active:scale-95 disabled:opacity-40"
              >
                <Image className="size-[19px] stroke-[1.8]" />
              </button>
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
                : 'ml-2.5 w-[46px] scale-100 opacity-100',
            )}
          >
            <button
              type="button"
              disabled={disabled || generating || isComposing}
              tabIndex={isComposing ? -1 : 0}
              onClick={() => onContinue?.()}
              aria-label="快进剧情"
              title="快进剧情"
              className="flex size-[46px] items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--secondary)_82%,var(--foreground)_14%)] text-foreground/85 shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:text-foreground active:scale-95 disabled:opacity-40"
            >
              <FastForward className="size-[19px] stroke-[1.9]" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
