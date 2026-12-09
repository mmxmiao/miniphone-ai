import {
  ChevronDown,
  ChevronLeft,
  Eraser,
  ImagePlus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { AppViewport } from '@/components/shell/AppViewport'
import { ScrollArea } from '@/components/ui/scroll-area'
import { saveImageBlob } from '@/lib/db'
import { cn } from '@/lib/utils'
import { useChatStore } from '@/stores/chatStore'
import { useSettingsStore } from '@/stores/settingsStore'
import type { AvatarPalette, Contact } from '@/types/chat'

const PALETTE_OPTIONS: ReadonlyArray<{
  value: AvatarPalette
  swatch: string
  label: string
}> = [
  { value: 'sand', swatch: 'bg-[#E2DBD2]', label: '暖沙' },
  { value: 'peach', swatch: 'bg-[#EAD1CD]', label: '柔桃' },
  { value: 'sage', swatch: 'bg-[#D5E1D7]', label: '浅苔' },
  { value: 'mist', swatch: 'bg-[#D8DFE6]', label: '薄雾' },
  { value: 'lavender', swatch: 'bg-[#DDD8EA]', label: '淡紫' },
]

const FIELD_CLASS =
  'w-full rounded-xl bg-secondary px-3.5 text-[15.5px] text-foreground outline-none transition-shadow placeholder:text-muted-foreground/75 focus:ring-1 focus:ring-primary/25'

function CharacterDetailForm({
  conversationId,
  contact,
}: {
  conversationId: string
  contact: Contact
}) {
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const wallpaperInputRef = useRef<HTMLInputElement>(null)
  const updateCharacter = useChatStore((s) => s.updateCharacter)
  const clearConversation = useChatStore((s) => s.clearConversation)
  const deleteCharacter = useChatStore((s) => s.deleteCharacter)
  const globalPersona = useSettingsStore((s) => s.userProfile.persona)

  const isAssistant = Boolean(contact.isAssistant)

  const [name, setName] = useState(contact.name)
  const [subtitle, setSubtitle] = useState(contact.subtitle)
  const [bio, setBio] = useState(contact.bio)
  const [palette, setPalette] = useState<AvatarPalette>(contact.palette)
  const [avatarImageId, setAvatarImageId] = useState<string | undefined>(
    contact.avatarImageId,
  )
  const [characterPrompt, setCharacterPrompt] = useState(
    contact.characterPrompt ?? '',
  )
  const [imPrompt, setImPrompt] = useState(contact.imPrompt ?? '')
  const [scenePrompt, setScenePrompt] = useState(contact.scenePrompt ?? '')
  const [greeting, setGreeting] = useState(contact.greeting ?? '')
  const [greetingScene, setGreetingScene] = useState(contact.greetingScene ?? '')
  const [userPersonaOverride, setUserPersonaOverride] = useState(
    contact.userPersonaOverride ?? '',
  )
  const [enableUnsentDraft, setEnableUnsentDraft] = useState(
    contact.enableUnsentDraft !== false,
  )
  const [chatWallpaperImageId, setChatWallpaperImageId] = useState<
    string | undefined
  >(contact.chatWallpaperImageId)

  const [nameError, setNameError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<'clear' | 'delete' | null>(null)

  const previewContact: Contact = {
    ...contact,
    name: name.trim() || contact.name,
    subtitle: subtitle.trim() || '自定义角色',
    palette,
    avatarImageId,
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    try {
      const record = await saveImageBlob(file, { name: file.name })
      setAvatarImageId(record.id)
      setNotice(null)
    } catch (error) {
      console.error('[miniphone-ai] 保存头像失败', error)
    }
  }

  async function handleWallpaperUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    try {
      const record = await saveImageBlob(file, { name: file.name })
      setChatWallpaperImageId(record.id)
      setNotice(null)
    } catch (error) {
      console.error('[miniphone-ai] 保存专属壁纸失败', error)
    }
  }

  async function handleSave() {
    if (isAssistant) return
    const trimmed = name.trim()
    if (!trimmed) {
      setNameError('请填写角色名字')
      return
    }
    setSaving(true)
    setNotice(null)
    try {
      await updateCharacter(contact.id, {
        name: trimmed,
        subtitle,
        bio,
        palette,
        avatarImageId: avatarImageId ?? null,
        characterPrompt,
        imPrompt,
        scenePrompt,
        greeting,
        greetingScene,
        userPersonaOverride,
        enableUnsentDraft,
        chatWallpaperImageId: chatWallpaperImageId ?? null,
      })
      setNotice('已保存设定')
    } finally {
      setSaving(false)
    }
  }

  async function handleClearHistory() {
    await clearConversation(conversationId, { keepOpening: true })
    setConfirmAction(null)
    setNotice('已重置聊天记录')
  }

  async function handleDeleteCharacter() {
    const ok = await deleteCharacter(contact.id)
    if (ok) {
      navigate('/messages', { replace: true })
    }
  }

  return (
    <>
      <header
        className="flex shrink-0 items-center gap-1 border-b border-border/80 px-3 pb-3"
        style={{ paddingTop: 'max(0.7rem, var(--safe-top))' }}
      >
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="返回"
          className="flex size-9 items-center justify-center rounded-full text-foreground transition-colors active:bg-secondary"
        >
          <ChevronLeft className="size-[22px] stroke-[1.9]" />
        </button>
        <h1 className="flex-1 text-center text-[16px] font-semibold text-foreground">
          {isAssistant ? '小助手信息' : '角色资料'}
        </h1>
        {isAssistant ? (
          <span className="w-12" aria-hidden />
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="rounded-full px-3 py-1.5 text-[14px] font-medium text-primary transition-opacity active:opacity-65 disabled:opacity-45"
          >
            保存
          </button>
        )}
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-6 px-6 py-6 pb-12">
          {notice ? (
            <p
              role="status"
              className="rounded-2xl bg-badge-soft px-4 py-2.5 text-center text-[13px] font-medium text-badge-soft-fg"
            >
              {notice}
            </p>
          ) : null}

          {isAssistant ? (
            <section className="flex flex-col items-center gap-3 rounded-2xl bg-secondary/55 px-5 py-6 text-center">
              <ContactAvatar contact={contact} size="lg" ring="accent" />
              <div>
                <h2 className="text-[17px] font-semibold text-foreground">
                  {contact.name}
                </h2>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  {contact.subtitle}
                </p>
              </div>
              <p className="max-w-xs text-[13px] leading-relaxed text-muted-foreground">
                {contact.bio}
              </p>
            </section>
          ) : (
            <>
              {/* 头像与色系 */}
              <div className="flex items-center gap-4 rounded-2xl bg-secondary/55 p-4">
                <ContactAvatar contact={previewContact} size="lg" />
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex items-center gap-2">
                    {PALETTE_OPTIONS.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        aria-label={`选择${item.label}色系`}
                        onClick={() => {
                          setPalette(item.value)
                          setAvatarImageId(undefined)
                          setNotice(null)
                        }}
                        className={cn(
                          'size-6 rounded-full transition-transform active:scale-90',
                          item.swatch,
                          !avatarImageId && palette === item.value
                            ? 'ring-2 ring-primary ring-offset-2 ring-offset-background'
                            : 'opacity-80',
                        )}
                      />
                    ))}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarUpload}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors active:text-foreground"
                  >
                    <ImagePlus className="size-3.5" />
                    {avatarImageId ? '更换图片头像' : '上传图片头像'}
                  </button>
                </div>
              </div>

              {/* 基本资料 */}
              <section className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-foreground/85">
                    名字
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value)
                      setNotice(null)
                      if (nameError) setNameError(null)
                    }}
                    className={cn(FIELD_CLASS, 'h-11')}
                  />
                  {nameError ? (
                    <p className="mt-1.5 text-[12.5px] text-destructive">{nameError}</p>
                  ) : null}
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-foreground/85">
                    简短标签
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={subtitle}
                    onChange={(e) => {
                      setSubtitle(e.target.value)
                      setNotice(null)
                    }}
                    placeholder="聊天页顶部展示的一行短标签"
                    className={cn(FIELD_CLASS, 'h-11')}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-foreground/85">
                    一句话简介
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={bio}
                    onChange={(e) => {
                      setBio(e.target.value)
                      setNotice(null)
                    }}
                    placeholder="联系人列表显示的简介"
                    className={cn(FIELD_CLASS, 'h-11')}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-foreground/85">
                    共用角色设定
                  </label>
                  <textarea
                    rows={5}
                    value={characterPrompt}
                    onChange={(e) => {
                      setCharacterPrompt(e.target.value)
                      setNotice(null)
                    }}
                    placeholder="TA 的身份、性格、和你的关系、动机与边界"
                    className={cn(FIELD_CLASS, 'py-3 leading-relaxed')}
                  />
                </div>
              </section>

              {/* 线上/线下专属设定 */}
              <details className="group rounded-2xl bg-secondary/45 px-4 py-3.5" open>
                <summary className="flex cursor-pointer list-none items-center justify-between text-[13.5px] font-medium text-foreground/85 select-none">
                  <span>线上与剧情模式设定</span>
                  <ChevronDown className="size-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180" />
                </summary>
                <div className="mt-3.5 space-y-3.5">
                  <div>
                    <label className="mb-1.5 block text-[12.5px] font-medium text-muted-foreground">
                      线上聊天口吻
                    </label>
                    <textarea
                      rows={2}
                      value={imPrompt}
                      onChange={(e) => {
                        setImPrompt(e.target.value)
                        setNotice(null)
                      }}
                      placeholder="私聊时的语气、口头禅、打字习惯"
                      className={cn(FIELD_CLASS, 'bg-background py-2.5 leading-relaxed')}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[12.5px] font-medium text-muted-foreground">
                      线下剧情人设
                    </label>
                    <textarea
                      rows={2}
                      value={scenePrompt}
                      onChange={(e) => {
                        setScenePrompt(e.target.value)
                        setNotice(null)
                      }}
                      placeholder="面对面剧情时的场景氛围、动作节奏"
                      className={cn(FIELD_CLASS, 'bg-background py-2.5 leading-relaxed')}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[12.5px] font-medium text-muted-foreground">
                      线上开场白
                    </label>
                    <textarea
                      rows={2}
                      value={greeting}
                      onChange={(e) => {
                        setGreeting(e.target.value)
                        setNotice(null)
                      }}
                      placeholder="空行分隔多条气泡"
                      className={cn(FIELD_CLASS, 'bg-background py-2.5 leading-relaxed')}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[12.5px] font-medium text-muted-foreground">
                      线下剧情开场
                    </label>
                    <textarea
                      rows={2}
                      value={greetingScene}
                      onChange={(e) => {
                        setGreetingScene(e.target.value)
                        setNotice(null)
                      }}
                      placeholder="剧情模式首段描写"
                      className={cn(FIELD_CLASS, 'bg-background py-2.5 leading-relaxed')}
                    />
                  </div>
                </div>
              </details>

              {/* 我对 TA 的专属身份 */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[13px] font-medium text-foreground/85">
                    我对 TA 的专属身份（可选）
                  </label>
                  <button
                    type="button"
                    onClick={() => navigate('/settings/profile')}
                    className="text-[12px] font-medium text-badge-soft-fg active:opacity-70"
                  >
                    全局人设
                  </button>
                </div>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={userPersonaOverride}
                  onChange={(e) => {
                    setUserPersonaOverride(e.target.value)
                    setNotice(null)
                  }}
                  placeholder={
                    globalPersona
                      ? `留空将使用全局人设：${globalPersona.slice(0, 36)}${globalPersona.length > 36 ? '…' : ''}`
                      : '例如：我是 TA 的合租室友 / 青梅竹马 / 刚入职的实习生'
                  }
                  className={cn(FIELD_CLASS, 'py-3 leading-relaxed')}
                />
              </section>

              {/* 专属聊天壁纸 */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-secondary/65 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-[14.5px] font-medium text-foreground">
                    专属聊天壁纸
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    {chatWallpaperImageId
                      ? '已设置仅对当前角色生效的背景图'
                      : '留空则跟随全局外观里的聊天壁纸'}
                  </p>
                </div>
                <input
                  ref={wallpaperInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleWallpaperUpload}
                />
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => wallpaperInputRef.current?.click()}
                    className="rounded-full bg-background px-3 py-1.5 text-[12.5px] font-medium text-foreground shadow-xs active:scale-95"
                  >
                    {chatWallpaperImageId ? '更换' : '上传'}
                  </button>
                  {chatWallpaperImageId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setChatWallpaperImageId(undefined)
                        setNotice(null)
                      }}
                      className="rounded-full px-2 py-1.5 text-[12.5px] font-medium text-muted-foreground active:text-foreground"
                    >
                      恢复默认
                    </button>
                  ) : null}
                </div>
              </div>

              {/* 线上未发出心声开关 */}
              <div className="flex items-center justify-between gap-4 rounded-2xl bg-secondary/65 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[14.5px] font-medium text-foreground">
                    <Sparkles className="size-4 text-[var(--champagne-icon)]" />
                    未发出的心声
                  </p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">
                    线上聊天时偶尔展示 TA 打了一半又删掉的真心话，不额外消耗请求
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enableUnsentDraft}
                  onClick={() => {
                    setEnableUnsentDraft((v) => !v)
                    setNotice(null)
                  }}
                  className={cn(
                    'relative h-7 w-12 shrink-0 rounded-full transition-colors',
                    enableUnsentDraft ? 'bg-primary' : 'bg-border',
                  )}
                >
                  <span
                    className={cn(
                      'absolute top-0.5 left-0.5 size-6 rounded-full bg-background shadow-sm transition-transform',
                      enableUnsentDraft && 'translate-x-5',
                    )}
                  />
                </button>
              </div>
            </>
          )}

          {/* 会话与危险操作 */}
          <section className="space-y-2.5 pt-1">
            <h2 className="text-[12.5px] font-medium text-muted-foreground">
              会话管理
            </h2>

            {confirmAction === 'clear' ? (
              <div className="rounded-2xl border border-border bg-secondary/60 p-4">
                <p className="text-[13.5px] leading-relaxed text-foreground">
                  确定清空当前所有聊天记录并回到初始开场白吗？此操作无法撤销。
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="h-9 flex-1 rounded-full bg-background text-[13px] font-medium text-foreground"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleClearHistory()}
                    className="h-9 flex-1 rounded-full bg-destructive text-[13px] font-medium text-white"
                  >
                    确认清空
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmAction('clear')}
                className="flex w-full items-center gap-3 rounded-2xl bg-secondary/65 px-4 py-3.5 text-left text-[14.5px] font-medium text-foreground transition-colors active:bg-secondary"
              >
                <Eraser className="size-[17px] text-muted-foreground stroke-[1.8]" />
                清空聊天记录
              </button>
            )}

            {!isAssistant ? (
              confirmAction === 'delete' ? (
                <div className="rounded-2xl border border-destructive/25 bg-destructive/[0.06] p-4">
                  <p className="text-[13.5px] leading-relaxed text-destructive">
                    确定删除角色「{contact.name}」以及 TA 的全部聊天记录吗？删除后无法恢复。
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="h-9 flex-1 rounded-full bg-background text-[13px] font-medium text-foreground"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCharacter()}
                      className="h-9 flex-1 rounded-full bg-destructive text-[13px] font-medium text-white"
                    >
                      确认删除
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmAction('delete')}
                  className="flex w-full items-center gap-3 rounded-2xl bg-destructive/[0.07] px-4 py-3.5 text-left text-[14.5px] font-medium text-destructive transition-colors active:bg-destructive/12"
                >
                  <Trash2 className="size-[17px] stroke-[1.8]" />
                  删除角色
                </button>
              )
            ) : null}
          </section>
        </div>
      </ScrollArea>
    </>
  )
}

export function CharacterDetailPage() {
  const { conversationId = '' } = useParams()
  const navigate = useNavigate()
  const hydrated = useChatStore((s) => s.hydrated)
  const conversation = useChatStore((s) =>
    s.conversations.find((c) => c.id === conversationId),
  )
  const contact = useChatStore((s) => {
    const conv = s.conversations.find((c) => c.id === conversationId)
    return conv ? s.contacts.find((c) => c.id === conv.contactId) : undefined
  })

  useEffect(() => {
    if (!hydrated) return
    if (!conversationId || !conversation || !contact) {
      navigate('/messages', { replace: true })
    }
  }, [hydrated, conversationId, conversation, contact, navigate])

  return (
    <AppViewport>
      {hydrated && conversation && contact ? (
        <CharacterDetailForm
          key={contact.id}
          conversationId={conversationId}
          contact={contact}
        />
      ) : (
        <div className="flex-1 bg-background" />
      )}
    </AppViewport>
  )
}
