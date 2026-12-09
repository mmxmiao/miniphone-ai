import {
  AlertCircle,
  BookOpen,
  Check,
  Download,
  Eye,
  MapPin,
  MessageCircle,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { exportMomentCardPng } from '@/lib/moment/exportCard'
import { formatMomentClock, isMomentFresh } from '@/lib/moment/generate'
import { cn } from '@/lib/utils'
import { useChatStore } from '@/stores/chatStore'
import { useSettingsStore } from '@/stores/settingsStore'
import type { ChatMode, Contact } from '@/types/chat'

const MONTHS_EN = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const

function formatEditorialDate(timestamp: number): string {
  const d = new Date(timestamp)
  return `${MONTHS_EN[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}`
}

type MomentModalProps = {
  contactId: string | null
  onClose: () => void
}

export function MomentModal({ contactId, onClose }: MomentModalProps) {
  const contact = useChatStore((s) =>
    contactId ? s.contacts.find((c) => c.id === contactId) : undefined,
  )
  if (!contactId || !contact) return null
  return <MomentModalBody key={contact.id} contact={contact} onClose={onClose} />
}

function MomentModalBody({
  contact,
  onClose,
}: {
  contact: Contact
  onClose: () => void
}) {
  const navigate = useNavigate()
  const apiConfig = useSettingsStore((s) => s.apiConfig)
  const refreshMoment = useChatStore((s) => s.refreshMoment)
  const enterChatFromMoment = useChatStore((s) => s.enterChatFromMoment)
  const hasFreshCache = isMomentFresh(contact.latestMoment)

  const [openedAt] = useState(() => Date.now())
  const [loading, setLoading] = useState(!hasFreshCache)
  const [error, setError] = useState<{ message: string; notConfigured?: boolean } | null>(
    null,
  )
  const [entering, setEntering] = useState<ChatMode | null>(null)
  const [exportState, setExportState] = useState<'idle' | 'saving' | 'saved'>('idle')

  // 心声交互：支持按住即时显影，也支持轻点锁定展开方便截屏阅读
  const [holdingThought, setHoldingThought] = useState(false)
  const [lockedThought, setLockedThought] = useState(false)
  const pressStartRef = useRef<number>(0)
  const abortRef = useRef<AbortController | null>(null)

  const fetchMoment = useCallback(
    async (force: boolean) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setLoading(true)
      setError(null)
      const res = await refreshMoment(contact.id, {
        force,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      setLoading(false)
      if (!res.ok) {
        setError({ message: res.error, notConfigured: res.notConfigured })
      } else if (force) {
        setLockedThought(false)
      }
    },
    [contact.id, refreshMoment],
  )

  useEffect(() => {
    if (!hasFreshCache) {
      const timer = setTimeout(() => {
        void fetchMoment(false)
      }, 0)
      return () => {
        clearTimeout(timer)
        abortRef.current?.abort()
      }
    }
    return () => {
      abortRef.current?.abort()
    }
  }, [hasFreshCache, fetchMoment])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  async function handleEnter(mode: ChatMode) {
    if (entering) return
    setEntering(mode)
    try {
      const convId = await enterChatFromMoment(contact.id, mode)
      onClose()
      if (convId) navigate(`/chat/${convId}`)
    } finally {
      setEntering(null)
    }
  }

  async function handleExportCard() {
    if (!moment || exportState === 'saving') return
    setExportState('saving')
    try {
      const isDark = document.documentElement.classList.contains('dark')
      const ok = await exportMomentCardPng({ contact, moment, dark: isDark })
      if (ok) {
        setExportState('saved')
        setTimeout(() => setExportState('idle'), 1800)
      } else {
        setExportState('idle')
      }
    } catch {
      setExportState('idle')
    }
  }

  const moment = contact.latestMoment
  const thoughtVisible = holdingThought || lockedThought
  const isDemoMode = Boolean(contact.isDemo && !apiConfig)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-5 backdrop-blur-[6px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${contact.name}此刻在做什么`}
    >
      <article
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up relative w-full max-w-[396px] overflow-hidden rounded-[30px] border border-border/90 bg-background shadow-[0_28px_72px_rgba(0,0,0,0.28)]"
      >
        {/* 杂志级香槟双层氛围光 */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-12 -right-12 size-56 rounded-full opacity-75 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, var(--match-ring) 0%, transparent 72%)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-16 -left-16 size-52 rounded-full opacity-45 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, var(--badge-soft) 0%, transparent 74%)',
          }}
        />

        {/* 顶部杂志报头栏 */}
        <div className="relative flex items-center justify-between border-b border-border/75 px-5 pt-4 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold tracking-[0.16em] text-[var(--champagne-icon)] uppercase">
              MOMENT · {formatEditorialDate(moment?.generatedAt ?? openedAt)}
            </span>
            {moment && !loading ? (
              <span className="text-[11.5px] text-muted-foreground">
                {formatMomentClock(moment.generatedAt)}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-0.5">
            {moment ? (
              <button
                type="button"
                disabled={exportState === 'saving'}
                onClick={() => void handleExportCard()}
                aria-label="保存 3:4 杂志晒图卡片"
                title="保存 3:4 杂志卡片图片"
                className={cn(
                  'flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors active:scale-95',
                  exportState === 'saved'
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                {exportState === 'saved' ? (
                  <>
                    <Check className="size-3.5 stroke-[2.3]" />
                    <span>已存图</span>
                  </>
                ) : (
                  <>
                    <Download className="size-3.5 stroke-[1.9]" />
                    <span>存图</span>
                  </>
                )}
              </button>
            ) : null}

            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchMoment(true)}
              aria-label="刷新此刻状态"
              title={isDemoMode ? '切换体验切片' : '刷新此刻状态'}
              className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-95 disabled:opacity-45"
            >
              <RefreshCw
                className={cn('size-3.5 stroke-[1.95]', loading && 'animate-spin')}
              />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-95"
            >
              <X className="size-4 stroke-[1.95]" />
            </button>
          </div>
        </div>

        {/* 角色抬头 */}
        <header className="relative flex items-center gap-3.5 px-5 pt-4 pb-2.5">
          <ContactAvatar contact={contact} size="md" ring="accent" showOnline />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-[17.5px] font-bold tracking-[-0.02em] text-foreground">
                {contact.name}
              </h2>
              {isDemoMode ? (
                <span className="shrink-0 rounded-full bg-badge-soft px-2 py-0.5 text-[10.5px] font-medium text-badge-soft-fg">
                  免 API 体验
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">
              {loading ? '正在悄悄靠近看看…' : contact.subtitle}
            </p>
          </div>
        </header>

        {/* 主体内容：地点胶囊 + 电影感微镜头 + 按住偷看心声 */}
        <div className="relative space-y-4 px-5 pt-1.5 pb-5">
          {loading && !moment ? (
            <div className="space-y-3 py-4">
              <div className="h-6 w-32 animate-pulse rounded-full bg-secondary" />
              <div className="space-y-2.5 pt-2">
                <div className="h-4 w-full animate-pulse rounded-lg bg-secondary" />
                <div className="h-4 w-11/12 animate-pulse rounded-lg bg-secondary" />
                <div className="h-4 w-4/5 animate-pulse rounded-lg bg-secondary" />
              </div>
              <div className="mt-4 h-20 w-full animate-pulse rounded-2xl bg-badge-soft/70" />
            </div>
          ) : error && !moment ? (
            <div className="space-y-3 rounded-2xl border border-destructive/20 bg-destructive/[0.05] p-4">
              <p className="flex items-start gap-2 text-[13.5px] leading-relaxed text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error.message}</span>
              </p>
              <div className="flex gap-2">
                {error.notConfigured ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      navigate('/settings/api')
                    }}
                    className="h-9 flex-1 rounded-full bg-primary text-[13px] font-medium text-primary-foreground"
                  >
                    3 秒配置 API
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void fetchMoment(true)}
                    className="h-9 flex-1 rounded-full bg-primary text-[13px] font-medium text-primary-foreground"
                  >
                    再试一次
                  </button>
                )}
              </div>
            </div>
          ) : moment ? (
            <>
              {/* 地点胶囊 */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-secondary/75 px-3 py-1 text-[12px] font-medium text-foreground/85">
                  <MapPin className="size-3.5 text-[var(--champagne-icon)] stroke-[2]" />
                  {moment.location}
                </span>
                {isDemoMode ? (
                  <span className="text-[11px] text-muted-foreground/85">
                    点右上角刷新可切场景
                  </span>
                ) : loading ? (
                  <span className="text-[11.5px] text-muted-foreground">更新中…</span>
                ) : null}
              </div>

              {/* 电影感微镜头正文 */}
              <div className="relative pt-1">
                <span
                  aria-hidden
                  className="pointer-events-none absolute -top-3 -left-1 font-serif text-[38px] leading-none text-[var(--match-ring)]/65 select-none"
                >
                  “
                </span>
                <p
                  className={cn(
                    'pl-3 text-[15px] leading-[1.92] tracking-[0.008em] whitespace-pre-wrap text-foreground/90 transition-opacity duration-200',
                    loading && 'opacity-55',
                  )}
                >
                  {moment.scene}
                </p>
              </div>

              {/* 触感偷看心声卡片 */}
              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={() => {
                  pressStartRef.current = Date.now()
                  setHoldingThought(true)
                }}
                onPointerUp={() => {
                  const elapsed = Date.now() - pressStartRef.current
                  setHoldingThought(false)
                  if (elapsed < 260) {
                    setLockedThought((v) => !v)
                  }
                }}
                onPointerLeave={() => setHoldingThought(false)}
                onPointerCancel={() => setHoldingThought(false)}
                className={cn(
                  'chat-pressable group relative w-full overflow-hidden rounded-[22px] border px-4 py-3.5 text-left transition-all duration-200',
                  thoughtVisible
                    ? 'border-[var(--champagne-icon)]/45 bg-badge-soft shadow-[0_6px_20px_rgba(181,125,112,0.12)]'
                    : 'border-[var(--match-ring)]/65 bg-badge-soft/65 hover:bg-badge-soft/85',
                )}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[0.02em] text-badge-soft-fg">
                    <Sparkles className="size-3.5 text-[var(--champagne-icon)]" />
                    {thoughtVisible ? '未说出口的心声' : '按住或轻点 · 偷看 TA 此刻心声'}
                  </span>
                  <Eye
                    className={cn(
                      'size-3.5 text-badge-soft-fg/80 transition-opacity',
                      thoughtVisible ? 'opacity-100' : 'opacity-55',
                    )}
                  />
                </div>
                <p
                  className={cn(
                    'font-serif text-[14.5px] leading-relaxed text-badge-soft-fg italic transition-all duration-300',
                    thoughtVisible
                      ? 'scale-100 opacity-100 blur-0'
                      : 'scale-[0.98] opacity-50 blur-[6.5px]',
                  )}
                >
                  「{moment.innerThought}」
                </p>
              </button>

              {error ? (
                <p className="text-[12px] text-destructive">{error.message}</p>
              ) : null}
            </>
          ) : null}

          {/* 底部双轨穿越操作 */}
          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              disabled={entering !== null}
              onClick={() => void handleEnter('im')}
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-secondary text-[14px] font-medium text-foreground transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              <MessageCircle className="size-4 stroke-[2]" />
              发消息
            </button>
            <button
              type="button"
              disabled={entering !== null || (!moment && loading)}
              onClick={() => void handleEnter('scene')}
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--user-bubble)] text-[14px] font-medium text-[var(--user-bubble-foreground)] shadow-[0_6px_18px_rgba(0,0,0,0.12)] transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              <BookOpen className="size-4 stroke-[2]" />
              推门去找 TA
            </button>
          </div>
        </div>
      </article>
    </div>
  )
}
