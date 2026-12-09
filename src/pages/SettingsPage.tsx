import {
  Bell,
  ChevronRight,
  Clock,
  Database,
  KeyRound,
  Palette,
  UserRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { PageHeader } from '@/components/shell/PageHeader'
import { ScrollArea } from '@/components/ui/scroll-area'
import { describeApiConfig } from '@/lib/api/config'
import { describeAppearance } from '@/lib/theme/appearance'
import { cn } from '@/lib/utils'
import { useChatStore } from '@/stores/chatStore'
import { useSettingsStore } from '@/stores/settingsStore'

type SettingsItem = {
  icon: LucideIcon
  title: string
  desc: string
  to?: string
  toggle?: {
    checked: boolean
    onChange: (next: boolean) => void
  }
}

export function SettingsPage() {
  const navigate = useNavigate()
  const apiConfig = useSettingsStore((s) => s.apiConfig)
  const loaded = useSettingsStore((s) => s.loaded)
  const userProfile = useSettingsStore((s) => s.userProfile)
  const appearance = useSettingsStore((s) => s.appearance)
  const chatPreferences = useSettingsStore((s) => s.chatPreferences)
  const saveChatPreferences = useSettingsStore((s) => s.saveChatPreferences)
  const persistent = useChatStore((s) => s.persistent)

  const apiDesc = !loaded
    ? '读取中…'
    : apiConfig
      ? describeApiConfig(apiConfig)
      : '未配置 · 点击填写你自己的 LLM 接口'

  const sections: ReadonlyArray<{ title: string; items: SettingsItem[] }> = [
    {
      title: '连接与数据',
      items: [
        { icon: KeyRound, title: '模型与 API', desc: apiDesc, to: '/settings/api' },
        {
          icon: Database,
          title: '本地存储',
          desc: persistent
            ? '聊天记录与图片保存在本机 IndexedDB'
            : '浏览器存储不可用，本次聊天不会被保存',
        },
      ],
    },
    {
      title: '体验',
      items: [
        {
          icon: UserRound,
          title: '我的资料',
          desc: userProfile.persona
            ? `${userProfile.name} · 已设置我的人设`
            : `${userProfile.name} · 头像、昵称与我的人设`,
          to: '/settings/profile',
        },
        {
          icon: Palette,
          title: '外观与美化',
          desc: describeAppearance(appearance),
          to: '/settings/appearance',
        },
        {
          icon: Clock,
          title: '时间感知',
          desc: chatPreferences.timeAwareness
            ? '已开启 · 附带最近 20 条消息时间与当前时刻'
            : '已关闭 · 对话不向 AI 传递现实时间',
          toggle: {
            checked: chatPreferences.timeAwareness,
            onChange: (next) =>
              void saveChatPreferences({
                ...chatPreferences,
                timeAwareness: next,
              }),
          },
        },
        { icon: Bell, title: '通知', desc: '消息提醒偏好' },
      ],
    },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <PageHeader title="设置" />
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-6 px-6 pb-8">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="mb-2.5 text-[12.5px] font-medium text-muted-foreground">
                {section.title}
              </h2>
              <div className="overflow-hidden rounded-2xl bg-secondary/65">
                {section.items.map(({ icon: Icon, title, desc, to, toggle }, idx) =>
                  toggle ? (
                    <div
                      key={title}
                      className={cn(
                        'flex w-full items-center gap-3.5 px-4 py-3.5 text-left',
                        idx > 0 && 'border-t border-border/80',
                      )}
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background text-foreground/80">
                        <Icon className="size-[17px] stroke-[1.8]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-medium text-foreground">
                          {title}
                        </span>
                        <span className="mt-0.5 block truncate text-[12.5px] text-muted-foreground">
                          {desc}
                        </span>
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-label={title}
                        aria-checked={toggle.checked}
                        onClick={() => toggle.onChange(!toggle.checked)}
                        className={cn(
                          'relative h-7 w-12 shrink-0 rounded-full transition-colors',
                          toggle.checked ? 'bg-primary' : 'bg-border',
                        )}
                      >
                        <span
                          className={cn(
                            'absolute top-0.5 left-0.5 size-6 rounded-full bg-background shadow-sm transition-transform',
                            toggle.checked && 'translate-x-5',
                          )}
                        />
                      </button>
                    </div>
                  ) : (
                    <button
                      key={title}
                      type="button"
                      onClick={to ? () => navigate(to) : undefined}
                      className={cn(
                        'flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors active:bg-secondary',
                        idx > 0 && 'border-t border-border/80',
                      )}
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background text-foreground/80">
                        <Icon className="size-[17px] stroke-[1.8]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-medium text-foreground">
                          {title}
                        </span>
                        <span className="mt-0.5 block truncate text-[12.5px] text-muted-foreground">
                          {desc}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
                    </button>
                  ),
                )}
              </div>
            </section>
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}
