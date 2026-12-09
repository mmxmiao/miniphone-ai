import { Check, ChevronLeft, ImagePlus, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'

import { ChatWallpaperLayer } from '@/components/chat/ChatWallpaperLayer'
import { AppViewport } from '@/components/shell/AppViewport'
import { ScrollArea } from '@/components/ui/scroll-area'
import { saveImageBlob } from '@/lib/db'
import {
  WALLPAPER_GRADIENTS,
  type BubblePreset,
  type ChatFontSize,
  type ColorScheme,
  type WallpaperPreset,
} from '@/lib/theme/appearance'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settingsStore'

const SCHEME_OPTIONS: ReadonlyArray<{ value: ColorScheme; label: string }> = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '纯白浅色' },
  { value: 'dark', label: '曜石深色' },
]

const BUBBLE_OPTIONS: ReadonlyArray<{
  value: BubblePreset
  label: string
  swatch: string
}> = [
  { value: 'obsidian', label: '曜石', swatch: 'bg-[#3f3f46]' },
  { value: 'champagne', label: '香槟', swatch: 'bg-[#8f635e]' },
  { value: 'sage', label: '浅苔', swatch: 'bg-[#556e5c]' },
  { value: 'mist', label: '雾蓝', swatch: 'bg-[#4f6375]' },
  { value: 'lavender', label: '微紫', swatch: 'bg-[#665c7d]' },
]

const FONT_OPTIONS: ReadonlyArray<{ value: ChatFontSize; label: string }> = [
  { value: 'sm', label: '紧凑' },
  { value: 'md', label: '标准' },
  { value: 'lg', label: '舒展' },
]

const WALLPAPER_OPTIONS: ReadonlyArray<{
  value: Exclude<WallpaperPreset, 'custom'>
  label: string
  preview?: string
}> = [
  { value: 'none', label: '极简纯底' },
  { value: 'warm-paper', label: '暖纸微光', preview: WALLPAPER_GRADIENTS['warm-paper'].light },
  { value: 'blush-mist', label: '香槟晨雾', preview: WALLPAPER_GRADIENTS['blush-mist'].light },
  { value: 'twilight-silk', label: '暮色丝绒', preview: WALLPAPER_GRADIENTS['twilight-silk'].light },
]

export function AppearanceSettingsPage() {
  const navigate = useNavigate()
  const appearance = useSettingsStore((s) => s.appearance)
  const saveAppearance = useSettingsStore((s) => s.saveAppearance)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function patch(next: Partial<typeof appearance>) {
    void saveAppearance({ ...appearance, ...next })
  }

  async function handleWallpaperUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    try {
      const record = await saveImageBlob(file, { name: file.name })
      void saveAppearance({
        ...appearance,
        wallpaperPreset: 'custom',
        customWallpaperImageId: record.id,
      })
    } catch (error) {
      console.error('[miniphone-ai] 保存聊天壁纸失败', error)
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
          className="flex size-9 items-center justify-center rounded-full text-foreground transition-colors active:bg-secondary"
        >
          <ChevronLeft className="size-[22px] stroke-[1.9]" />
        </button>
        <h1 className="flex-1 text-center text-[16px] font-semibold text-foreground">
          外观与美化
        </h1>
        <span className="w-9" aria-hidden />
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-7 px-6 py-6 pb-12">
          {/* 实时预览卡 */}
          <section>
            <h2 className="mb-2.5 text-[12.5px] font-medium text-muted-foreground">
              实时预览
            </h2>
            <div className="relative overflow-hidden rounded-[24px] border border-border bg-background p-4 shadow-[0_4px_20px_rgba(0,0,0,0.03)]">
              <ChatWallpaperLayer appearance={appearance} />
              <div className="relative z-10 space-y-2.5">
                <div className="flex justify-start">
                  <div className="max-w-[78%] rounded-[20px] rounded-bl-[6px] bg-secondary/92 px-3.5 py-2 text-[length:var(--chat-font-size)] leading-[1.55] text-foreground backdrop-blur-xs">
                    外面下小雨了，记得带伞
                  </div>
                </div>
                <div className="flex justify-end">
                  <div className="max-w-[78%] rounded-[20px] rounded-br-[6px] bg-[var(--user-bubble)] px-3.5 py-2 text-[length:var(--chat-font-size)] leading-[1.55] text-[var(--user-bubble-foreground)]">
                    正准备出门呢，你在哪？
                  </div>
                </div>
                <p className="pt-1 text-[length:var(--chat-font-size)] leading-[1.7] text-foreground/80">
                  他把手里温热的纸杯换到左手，冲玻璃门外抬了抬下巴。
                </p>
              </div>
            </div>
          </section>

          {/* 深浅色 */}
          <section className="space-y-2.5">
            <h2 className="text-[12.5px] font-medium text-muted-foreground">
              主题模式
            </h2>
            <div className="flex gap-1.5 rounded-xl bg-secondary p-1">
              {SCHEME_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => patch({ colorScheme: option.value })}
                  className={cn(
                    'h-9 flex-1 rounded-lg text-[13.5px] font-medium transition-colors',
                    appearance.colorScheme === option.value
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </section>

          {/* 气泡色系 */}
          <section className="space-y-2.5">
            <h2 className="text-[12.5px] font-medium text-muted-foreground">
              气泡色系
            </h2>
            <div className="grid grid-cols-5 gap-2">
              {BUBBLE_OPTIONS.map((item) => {
                const active = appearance.bubblePreset === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => patch({ bubblePreset: item.value })}
                    className={cn(
                      'flex flex-col items-center gap-1.5 rounded-2xl border py-2.5 transition-all active:scale-95',
                      active
                        ? 'border-foreground/30 bg-secondary/80'
                        : 'border-transparent bg-secondary/45',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-7 items-center justify-center rounded-full text-white',
                        item.swatch,
                      )}
                    >
                      {active ? <Check className="size-3.5 stroke-[2.5]" /> : null}
                    </span>
                    <span className="text-[12px] font-medium text-foreground/85">
                      {item.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* 字号 */}
          <section className="space-y-2.5">
            <h2 className="text-[12.5px] font-medium text-muted-foreground">
              聊天字号
            </h2>
            <div className="flex gap-1.5 rounded-xl bg-secondary p-1">
              {FONT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => patch({ fontSize: option.value })}
                  className={cn(
                    'h-9 flex-1 rounded-lg text-[13.5px] font-medium transition-colors',
                    appearance.fontSize === option.value
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </section>

          {/* 聊天壁纸 */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[12.5px] font-medium text-muted-foreground">
                全局聊天壁纸
              </h2>
              <span className="text-[11.5px] text-muted-foreground">
                单角色可在角色资料页单独覆盖
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {WALLPAPER_OPTIONS.map((item) => {
                const active = appearance.wallpaperPreset === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => patch({ wallpaperPreset: item.value })}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl border p-3 text-left transition-all active:scale-[0.98]',
                      active
                        ? 'border-foreground/30 bg-secondary/80'
                        : 'border-border/80 bg-secondary/35',
                    )}
                  >
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-background"
                      style={item.preview ? { background: item.preview } : undefined}
                    >
                      {active ? (
                        <Check className="size-4 text-foreground stroke-[2.2]" />
                      ) : null}
                    </span>
                    <span className="text-[13.5px] font-medium text-foreground">
                      {item.label}
                    </span>
                  </button>
                )
              })}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleWallpaperUpload}
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  'flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl border text-[13.5px] font-medium transition-colors active:scale-[0.98]',
                  appearance.wallpaperPreset === 'custom'
                    ? 'border-foreground/30 bg-secondary text-foreground'
                    : 'border-border bg-secondary/50 text-foreground/85',
                )}
              >
                <ImagePlus className="size-4 stroke-[1.9]" />
                {appearance.customWallpaperImageId ? '更换自定义图片壁纸' : '上传自定义图片壁纸'}
              </button>
              {appearance.customWallpaperImageId ? (
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      wallpaperPreset: 'none',
                      customWallpaperImageId: undefined,
                    })
                  }
                  aria-label="清除自定义壁纸"
                  className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-destructive/[0.08] text-destructive transition-colors active:bg-destructive/15"
                >
                  <Trash2 className="size-4" />
                </button>
              ) : null}
            </div>
          </section>
        </div>
      </ScrollArea>
    </AppViewport>
  )
}
