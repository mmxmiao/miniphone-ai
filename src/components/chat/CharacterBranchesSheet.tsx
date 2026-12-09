import {
  BookOpen,
  Check,
  ChevronLeft,
  GitBranch,
  MessageCircle,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { openingTextForContact } from '@/lib/assistant/character'
import { cn } from '@/lib/utils'
import type { CreateBranchInput } from '@/stores/chatStore'
import type { ChatMode, Contact, Conversation } from '@/types/chat'

type CharacterBranchesSheetProps = {
  open: boolean
  contact: Contact
  branches: Conversation[]
  currentConversationId: string
  onClose: () => void
  onSelectBranch: (conversationId: string) => void
  onCreateBranch: (input: CreateBranchInput) => void
  onDeleteBranch: (conversationId: string) => void
  onAskAssistantDirector?: () => void
}

export function CharacterBranchesSheet({
  open,
  contact,
  branches,
  currentConversationId,
  onClose,
  onSelectBranch,
  onCreateBranch,
  onDeleteBranch,
  onAskAssistantDirector,
}: CharacterBranchesSheetProps) {
  if (!open) return null
  return (
    <CharacterBranchesSheetBody
      contact={contact}
      branches={branches}
      currentConversationId={currentConversationId}
      onClose={onClose}
      onSelectBranch={onSelectBranch}
      onCreateBranch={onCreateBranch}
      onDeleteBranch={onDeleteBranch}
      onAskAssistantDirector={onAskAssistantDirector}
    />
  )
}

type PresetOption = {
  id: string
  title: string
  mode: ChatMode
  content: string
  badge: string
}

function CharacterBranchesSheetBody({
  contact,
  branches,
  currentConversationId,
  onClose,
  onSelectBranch,
  onCreateBranch,
  onDeleteBranch,
  onAskAssistantDirector,
}: Omit<CharacterBranchesSheetProps, 'open'>) {
  const [view, setView] = useState<'list' | 'create'>('list')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const backdropDownRef = useRef(false)

  const presets = useMemo<PresetOption[]>(() => {
    const base: PresetOption[] = [
      {
        id: 'default-im',
        title: `平行日常线 ${branches.length + 1}`,
        mode: 'im',
        content: openingTextForContact(contact, 'im'),
        badge: '默认线上',
      },
      {
        id: 'default-scene',
        title: `平行剧情线 ${branches.length + 1}`,
        mode: 'scene',
        content: openingTextForContact(contact, 'scene'),
        badge: '默认剧情',
      },
    ]
    for (const alt of contact.alternateGreetings ?? []) {
      base.push({
        id: alt.id,
        title: alt.title,
        mode: alt.mode,
        content: alt.content,
        badge: alt.mode === 'scene' ? '备选剧情开局' : '备选线上开局',
      })
    }
    return base
  }, [contact, branches.length])

  const initialPreset = presets[2] ?? presets[0]
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset.id)
  const [branchTitle, setBranchTitle] = useState(initialPreset.title)
  const [branchMode, setBranchMode] = useState<ChatMode>(initialPreset.mode)
  const [openingContent, setOpeningContent] = useState(initialPreset.content)
  const [branchPersona, setBranchPersona] = useState('')

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const sortedBranches = useMemo(
    () => [...branches].sort((a, b) => b.updatedAt - a.updatedAt),
    [branches],
  )

  function handlePickPreset(preset: PresetOption) {
    setSelectedPresetId(preset.id)
    setBranchTitle(preset.title)
    setBranchMode(preset.mode)
    setOpeningContent(preset.content)
  }

  function handleSubmitCreate() {
    const trimmedOpening = openingContent.trim()
    if (!trimmedOpening) return
    onCreateBranch({
      title: branchTitle.trim() || `平行线 ${branches.length + 1}`,
      mode: branchMode,
      openingContent: trimmedOpening,
      userPersonaOverride: branchPersona.trim() || undefined,
    })
  }

  return (
    <div
      className="chat-pressable fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-[2px]"
      onPointerDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && backdropDownRef.current) {
          onClose()
        }
        backdropDownRef.current = false
      }}
      onContextMenu={(e) => {
        const target = e.target as HTMLElement | null
        if (target?.closest('input, textarea')) return
        e.preventDefault()
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${contact.name}的平行宇宙存档`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up flex max-h-[82vh] w-full max-w-lg flex-col rounded-t-[26px] border-t border-border/80 bg-background px-5 pt-3 shadow-[0_-8px_32px_rgba(0,0,0,0.12)]"
        style={{ paddingBottom: 'max(1.25rem, var(--safe-bottom))' }}
      >
        <div className="mx-auto mb-3.5 h-1 w-9 shrink-0 rounded-full bg-border" />

        {view === 'list' ? (
          <>
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <GitBranch className="size-[17px] shrink-0 text-[var(--champagne-icon)] stroke-[2]" />
                <h2 className="truncate text-[16px] font-semibold tracking-[-0.015em] text-foreground">
                  {contact.name} · 平行宇宙存档
                </h2>
                <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground">
                  {sortedBranches.length}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setView('create')}
                  className="flex h-8 items-center gap-1 rounded-full bg-primary px-3 text-[12.5px] font-medium text-primary-foreground transition-transform active:scale-95"
                >
                  <Plus className="size-3.5 stroke-[2.2]" />
                  开新平行线
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭"
                  className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors active:bg-secondary"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {contact.alternateGreetings && contact.alternateGreetings.length > 0 ? (
              <button
                type="button"
                onClick={() => setView('create')}
                className="mb-2.5 flex shrink-0 items-center justify-between rounded-2xl border border-[var(--match-ring)]/55 bg-badge-soft/55 px-3.5 py-2.5 text-left transition-colors active:bg-badge-soft"
              >
                <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-badge-soft-fg">
                  <Sparkles className="size-3.5 text-[var(--champagne-icon)]" />
                  角色卡自带 {contact.alternateGreetings.length} 个备选开局，可一键开新存档
                </span>
                <span className="text-[12px] font-semibold text-badge-soft-fg">
                  选择 →
                </span>
              </button>
            ) : null}

            <div className="no-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto pb-1">
              {sortedBranches.map((branch, idx) => {
                const isCurrent = branch.id === currentConversationId
                const isConfirming = confirmDeleteId === branch.id
                const label =
                  branch.title ||
                  (branch.id === contact.id
                    ? '主线'
                    : `平行线 ${sortedBranches.length - idx}`)

                return (
                  <div
                    key={branch.id}
                    className={cn(
                      'rounded-2xl border transition-colors',
                      isCurrent
                        ? 'border-[var(--match-ring)]/75 bg-badge-soft/55'
                        : 'border-border/75 bg-secondary/55',
                    )}
                  >
                    {isConfirming ? (
                      <div className="flex items-center justify-between gap-3 px-4 py-3">
                        <p className="min-w-0 truncate text-[13.5px] font-medium text-destructive">
                          {sortedBranches.length <= 1
                            ? `重置「${label}」回到初始开局？`
                            : `删除平行存档「${label}」？`}
                        </p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-8 rounded-full bg-background px-3 text-[12.5px] font-medium text-foreground active:scale-95"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null)
                              onDeleteBranch(branch.id)
                            }}
                            className="h-8 rounded-full bg-destructive px-3 text-[12.5px] font-medium text-white active:scale-95"
                          >
                            {sortedBranches.length <= 1 ? '重置' : '删除'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 pr-2">
                        <button
                          type="button"
                          onClick={() => onSelectBranch(branch.id)}
                          className="min-w-0 flex-1 px-4 py-3 text-left transition-opacity active:opacity-75"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[14.5px] font-semibold text-foreground">
                              {label}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                              {branch.mode === 'scene' ? (
                                <>
                                  <BookOpen className="size-2.5" />
                                  剧情
                                </>
                              ) : (
                                <>
                                  <MessageCircle className="size-2.5" />
                                  线上
                                </>
                              )}
                            </span>
                            {isCurrent ? (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-background/95 px-2 py-0.5 text-[11px] font-medium text-badge-soft-fg">
                                <Check className="size-3 stroke-[2.4]" />
                                当前
                              </span>
                            ) : null}
                          </div>
                          {branch.userPersonaOverride ? (
                            <p className="mt-0.5 truncate text-[11.5px] text-badge-soft-fg/85">
                              本线身份：{branch.userPersonaOverride}
                            </p>
                          ) : null}
                          <p className="mt-1 truncate text-[12.5px] text-muted-foreground">
                            {branch.lastMessage || '暂无消息'}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(branch.id)}
                          aria-label={`删除${label}`}
                          className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:bg-background/80 hover:text-destructive active:scale-95"
                        >
                          <Trash2 className="size-4 stroke-[1.8]" />
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {onAskAssistantDirector ? (
              <button
                type="button"
                onClick={onAskAssistantDirector}
                className="mt-2.5 flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-secondary text-[13px] font-medium text-foreground/85 transition-colors active:bg-secondary/80"
              >
                <Sparkles className="size-3.5 text-[var(--champagne-icon)]" />
                让小助手帮我导演一条新的 IF 线开局
              </button>
            ) : null}
          </>
        ) : (
          <div className="no-scrollbar flex min-h-0 flex-1 flex-col space-y-3.5 overflow-y-auto pb-1">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setView('list')}
                className="flex items-center gap-1 rounded-full py-1 pr-2.5 pl-1 text-[13px] font-medium text-muted-foreground active:bg-secondary"
              >
                <ChevronLeft className="size-4" />
                返回列表
              </button>
              <h2 className="text-[15.5px] font-semibold text-foreground">
                开启新平行宇宙
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="flex size-8 items-center justify-center rounded-full text-muted-foreground active:bg-secondary"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* 选择开局模板 */}
            <div className="space-y-1.5">
              <label className="block text-[12px] font-medium text-muted-foreground">
                选择开局（原主线聊天记录完整保留，互不串戏）
              </label>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {presets.map((preset) => {
                  const active = selectedPresetId === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePickPreset(preset)}
                      className={cn(
                        'flex max-w-[180px] shrink-0 flex-col items-start rounded-2xl border px-3 py-2 text-left transition-colors',
                        active
                          ? 'border-[var(--champagne-icon)] bg-badge-soft text-badge-soft-fg'
                          : 'border-border/80 bg-secondary/55 text-foreground/85',
                      )}
                    >
                      <span className="text-[10.5px] opacity-75">{preset.badge}</span>
                      <span className="mt-0.5 w-full truncate text-[12.5px] font-semibold">
                        {preset.title}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 存档名称与起始模式 */}
            <div className="grid grid-cols-[1fr_auto] gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-muted-foreground">
                  平行线名称
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={branchTitle}
                  onChange={(e) => setBranchTitle(e.target.value)}
                  placeholder="如：大学初遇 IF 线"
                  className="h-10 w-full rounded-xl bg-secondary px-3 text-[14.5px] text-foreground outline-none focus:ring-1 focus:ring-primary/25"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-muted-foreground">
                  起始模式
                </label>
                <div className="flex h-10 rounded-xl bg-secondary p-1">
                  <button
                    type="button"
                    onClick={() => setBranchMode('im')}
                    className={cn(
                      'rounded-lg px-2.5 text-[12.5px] font-medium transition-colors',
                      branchMode === 'im'
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground',
                    )}
                  >
                    线上
                  </button>
                  <button
                    type="button"
                    onClick={() => setBranchMode('scene')}
                    className={cn(
                      'rounded-lg px-2.5 text-[12.5px] font-medium transition-colors',
                      branchMode === 'scene'
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground',
                    )}
                  >
                    剧情
                  </button>
                </div>
              </div>
            </div>

            {/* 这条线里我的专属身份 */}
            <div>
              <label className="mb-1 block text-[12px] font-medium text-muted-foreground">
                在这条线里「我的身份」（可选，留空沿用角色默认）
              </label>
              <input
                type="text"
                maxLength={300}
                value={branchPersona}
                onChange={(e) => setBranchPersona(e.target.value)}
                placeholder="例如：我是刚搬来隔壁的插画师 / 高中同桌"
                className="h-10 w-full rounded-xl bg-secondary px-3 text-[14.5px] text-foreground outline-none focus:ring-1 focus:ring-primary/25"
              />
            </div>

            {/* 开场白编辑 */}
            <div>
              <label className="mb-1 block text-[12px] font-medium text-muted-foreground">
                开场白（可直接修改，线上模式用空行分隔多条气泡）
              </label>
              <textarea
                rows={4}
                value={openingContent}
                onChange={(e) => setOpeningContent(e.target.value)}
                className="w-full resize-none rounded-2xl bg-secondary px-3.5 py-2.5 text-[14px] leading-relaxed text-foreground outline-none focus:ring-1 focus:ring-primary/25"
              />
            </div>

            <button
              type="button"
              disabled={!openingContent.trim()}
              onClick={handleSubmitCreate}
              className="flex h-11 w-full shrink-0 items-center justify-center rounded-full bg-primary text-[14.5px] font-semibold text-primary-foreground transition-transform active:scale-[0.98] disabled:opacity-45"
            >
              创建并进入平行宇宙
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
