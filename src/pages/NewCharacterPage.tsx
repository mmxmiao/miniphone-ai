import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileUp,
  ImagePlus,
  Sparkles,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { AppViewport } from '@/components/shell/AppViewport'
import { ScrollArea } from '@/components/ui/scroll-area'
import { saveImageBlob } from '@/lib/db'
import { cn } from '@/lib/utils'
import { useChatStore } from '@/stores/chatStore'
import type { AvatarPalette, Contact } from '@/types/chat'

const PALETTE_OPTIONS: ReadonlyArray<{ value: AvatarPalette; swatch: string; label: string }> = [
  { value: 'sand', swatch: 'bg-[#E2DBD2]', label: '暖沙' },
  { value: 'peach', swatch: 'bg-[#EAD1CD]', label: '柔桃' },
  { value: 'sage', swatch: 'bg-[#D5E1D7]', label: '浅苔' },
  { value: 'mist', swatch: 'bg-[#D8DFE6]', label: '薄雾' },
  { value: 'lavender', swatch: 'bg-[#DDD8EA]', label: '淡紫' },
]

const FIELD_CLASS =
  'w-full rounded-xl bg-secondary px-3.5 text-[16px] text-foreground outline-none transition-shadow placeholder:text-muted-foreground/75 focus:ring-1 focus:ring-primary/25'

export function NewCharacterPage() {
  const navigate = useNavigate()
  const createCharacter = useChatStore((s) => s.createCharacter)
  const importCharacterFromCard = useChatStore((s) => s.importCharacterFromCard)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cardInputRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [palette, setPalette] = useState<AvatarPalette>('sand')
  const [avatarImageId, setAvatarImageId] = useState<string | undefined>(undefined)
  const [characterPrompt, setCharacterPrompt] = useState('')
  const [imPrompt, setImPrompt] = useState('')
  const [scenePrompt, setScenePrompt] = useState('')
  const [greeting, setGreeting] = useState('')
  const [greetingScene, setGreetingScene] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [cardError, setCardError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const previewContact: Contact = {
    id: 'preview',
    name: name.trim() || '新角色',
    subtitle: subtitle.trim() || '自定义角色',
    bio: '',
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
    } catch (error) {
      console.error('[miniphone-ai] 保存头像失败', error)
    }
  }

  async function handleCardImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setCardError(null)
    setImporting(true)
    try {
      const { conversationId } = await importCharacterFromCard(file)
      navigate(`/chat/${conversationId}`, { replace: true })
    } catch (err) {
      setCardError(err instanceof Error ? err.message : '角色卡解析失败')
    } finally {
      setImporting(false)
    }
  }

  async function handleCreate() {
    const trimmed = name.trim()
    if (!trimmed) {
      setNameError('请填写角色名字')
      return
    }
    setSubmitting(true)
    try {
      const contact = await createCharacter({
        name: trimmed,
        subtitle,
        palette,
        avatarImageId,
        characterPrompt,
        imPrompt,
        scenePrompt,
        greeting,
        greetingScene,
      })
      navigate(`/chat/${contact.id}`, { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AppViewport>
      <header
        className="flex shrink-0 items-center gap-1 px-3 pb-3"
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
        <h1 className="text-[20px] font-bold tracking-[-0.02em] text-foreground">
          新建角色
        </h1>
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-6 px-6 pb-10">
          {/* 两大零门槛干货入口：小助手全能建卡 + 酒馆 PNG/JSON 一键导入 */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => navigate('/chat/assistant/new')}
              className="flex w-full items-center gap-3.5 rounded-2xl bg-secondary/80 px-4 py-3.5 text-left transition-all active:scale-[0.99] active:bg-secondary"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#222226] to-[#3B3B42] text-white dark:from-[#E8E8ED] dark:to-[#CFCFD6] dark:text-[#161618]">
                <Sparkles className="size-[18px] stroke-[1.85]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-foreground">
                  让小助手帮我创建（支持联网搜原作）
                </span>
                <span className="mt-0.5 block text-[12.5px] text-muted-foreground">
                  搜原作自动补全人设+世界书 · 开局生人 · 贴台词提取口吻
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/65" />
            </button>

            <input
              ref={cardInputRef}
              type="file"
              accept=".png,.json,image/png,application/json"
              className="hidden"
              onChange={handleCardImport}
            />
            <button
              type="button"
              disabled={importing}
              onClick={() => cardInputRef.current?.click()}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-border/90 bg-secondary/45 px-4 py-3.5 text-left transition-all active:scale-[0.99] active:bg-secondary disabled:opacity-50"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-badge-soft text-badge-soft-fg">
                <FileUp className="size-[18px] stroke-[1.9]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-foreground">
                  {importing ? '正在解析角色卡…' : '导入酒馆角色卡（PNG / JSON）'}
                </span>
                <span className="mt-0.5 block text-[12.5px] text-muted-foreground">
                  完整解析 SillyTavern V2/V3 人设、头像、世界书与多开局
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/65" />
            </button>

            {cardError ? (
              <p className="rounded-xl bg-destructive/[0.08] px-3.5 py-2 text-[12.5px] text-destructive">
                {cardError}
              </p>
            ) : null}
          </div>

          {/* 手动创建表单 */}
          <section className="space-y-4">
            <h2 className="text-[12.5px] font-medium text-muted-foreground">
              或手动填写设定
            </h2>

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
                  if (nameError) setNameError(null)
                }}
                placeholder="给角色起个名字"
                className={cn(FIELD_CLASS, 'h-11')}
              />
              {nameError ? (
                <p className="mt-1.5 text-[12.5px] text-destructive">{nameError}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-foreground/85">
                简短标签（可选）
              </label>
              <input
                type="text"
                maxLength={40}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="例如：自由摄影师 · 慢节奏"
                className={cn(FIELD_CLASS, 'h-11')}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-foreground/85">
                角色设定
              </label>
              <textarea
                rows={5}
                value={characterPrompt}
                onChange={(e) => setCharacterPrompt(e.target.value)}
                placeholder="写下 TA 的身份、性格、和你的关系、说话习惯等，聊天时会自动注入上下文"
                className={cn(FIELD_CLASS, 'py-3 leading-relaxed')}
              />
            </div>

            <details className="group rounded-2xl bg-secondary/45 px-4 py-3">
              <summary className="flex cursor-pointer list-none items-center justify-between text-[13.5px] font-medium text-foreground/80 select-none">
                <span>线上/剧情进阶设定（可选）</span>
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
                    onChange={(e) => setImPrompt(e.target.value)}
                    placeholder="线上私聊时的语气、口头禅、打字习惯"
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
                    onChange={(e) => setScenePrompt(e.target.value)}
                    placeholder="面对面剧情时的场景氛围、动作风格"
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
                    onChange={(e) => setGreeting(e.target.value)}
                    placeholder="TA 主动发来的第一句话（空行分隔多条气泡）"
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
                    onChange={(e) => setGreetingScene(e.target.value)}
                    placeholder="切换到剧情模式时的第一段开场描写"
                    className={cn(FIELD_CLASS, 'bg-background py-2.5 leading-relaxed')}
                  />
                </div>
              </div>
            </details>

            <div className="pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={handleCreate}
                className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-[15px] font-semibold text-primary-foreground transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                创建并开聊
              </button>
            </div>
          </section>
        </div>
      </ScrollArea>
    </AppViewport>
  )
}
