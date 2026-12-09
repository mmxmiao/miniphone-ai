import { ChevronLeft, ImagePlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { ContactAvatar } from '@/components/chat/ContactAvatar'
import { AppViewport } from '@/components/shell/AppViewport'
import { ScrollArea } from '@/components/ui/scroll-area'
import { saveImageBlob } from '@/lib/db'
import { userProfileAsContact } from '@/lib/user/profile'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settingsStore'
import type { AvatarPalette } from '@/types/chat'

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

export function ProfileSettingsPage() {
  const navigate = useNavigate()
  const stored = useSettingsStore((s) => s.userProfile)
  const saveUserProfile = useSettingsStore((s) => s.saveUserProfile)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState(stored.name)
  const [palette, setPalette] = useState<AvatarPalette>(stored.palette)
  const [avatarImageId, setAvatarImageId] = useState<string | undefined>(
    stored.avatarImageId,
  )
  const [persona, setPersona] = useState(stored.persona ?? '')
  const [saving, setSaving] = useState(false)

  const previewContact = userProfileAsContact({
    name: name.trim() || '我',
    palette,
    avatarImageId,
  })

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

  async function handleSave() {
    setSaving(true)
    try {
      await saveUserProfile({
        name: name.trim() || '我',
        palette,
        avatarImageId,
        persona: persona.trim() || undefined,
      })
      navigate(-1)
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppViewport>
      <header
        className="flex shrink-0 items-center gap-1 border-b border-border/80 px-3 pb-3"
        style={{ paddingTop: 'max(0.7rem, var(--safe-top))' }}
      >
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="返回"
          className="flex size-9 items-center justify-center rounded-full text-foreground active:bg-secondary"
        >
          <ChevronLeft className="size-[22px] stroke-[1.9]" />
        </button>
        <h1 className="flex-1 text-center text-[16px] font-semibold text-foreground">
          我的资料
        </h1>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="rounded-full px-3 py-1.5 text-[14px] font-medium text-primary disabled:opacity-50"
        >
          保存
        </button>
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-6 px-6 py-6">
          <div className="flex flex-col items-center gap-4">
            <ContactAvatar contact={previewContact} size="lg" />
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
              className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-4 py-2 text-[13px] font-medium text-foreground/90 active:scale-95"
            >
              <ImagePlus className="size-4 stroke-[1.9]" />
              {avatarImageId ? '更换头像' : '上传头像'}
            </button>
          </div>

          <div className="space-y-2">
            <label className="text-[12.5px] font-medium text-muted-foreground">
              聊天里显示的名字
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="我"
              className="w-full rounded-xl bg-secondary px-3.5 py-2.5 text-[16px] text-foreground outline-none placeholder:text-muted-foreground/75 focus:ring-1 focus:ring-primary/25"
            />
          </div>

          <div className="space-y-2">
            <label className="text-[12.5px] font-medium text-muted-foreground">
              我的人设（自动注入 AI 上下文）
            </label>
            <textarea
              rows={4}
              maxLength={2000}
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              placeholder="例如：在读研究生，性格慢热爱吐槽，晚上容易失眠。填写后所有角色都会记住你的身份与设定；也可以在单个角色的资料页单独覆盖。"
              className="w-full rounded-xl bg-secondary px-3.5 py-3 text-[15px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/75 focus:ring-1 focus:ring-primary/25"
            />
            <p className="text-[12px] leading-snug text-muted-foreground">
              留空则不额外注入设定；与角色聊天时，角色会优先使用你在该角色资料页填写的「专属身份」。
            </p>
          </div>

          <div className="space-y-2.5">
            <span className="text-[12.5px] font-medium text-muted-foreground">
              无照片时的底色
            </span>
            <div className="flex flex-wrap gap-2">
              {PALETTE_OPTIONS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setPalette(item.value)}
                  className={cn(
                    'flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors',
                    palette === item.value
                      ? 'border-foreground/25 bg-background text-foreground'
                      : 'border-transparent bg-secondary text-muted-foreground',
                  )}
                >
                  <span className={cn('size-4 rounded-full', item.swatch)} />
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </ScrollArea>
    </AppViewport>
  )
}