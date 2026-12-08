import { Bell, ChevronRight, Database, KeyRound, Palette, UserRound } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { PageHeader } from '@/components/shell/PageHeader'
import { ScrollArea } from '@/components/ui/scroll-area'
import { describeApiConfig } from '@/lib/api/config'
import { cn } from '@/lib/utils'
import { useChatStore } from '@/stores/chatStore'
import { useSettingsStore } from '@/stores/settingsStore'

type SettingsItem = {
  icon: LucideIcon
  title: string
  desc: string
  to?: string
}

export function SettingsPage() {
  const navigate = useNavigate()
  const apiConfig = useSettingsStore((s) => s.apiConfig)
  const loaded = useSettingsStore((s) => s.loaded)
  const userProfile = useSettingsStore((s) => s.userProfile)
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
          desc: `${userProfile.name} · 聊天头像与昵称`,
          to: '/settings/profile',
        },
        { icon: Palette, title: '外观', desc: '纯白极简 · 跟随系统深浅' },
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
                {section.items.map(({ icon: Icon, title, desc, to }, idx) => (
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
                ))}
              </div>
            </section>
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}
