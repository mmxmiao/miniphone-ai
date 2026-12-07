import { Bell, ChevronRight, Database, KeyRound, Palette } from 'lucide-react'

import { PageHeader } from '@/components/shell/PageHeader'
import { ScrollArea } from '@/components/ui/scroll-area'

const sections = [
  {
    title: '连接与数据',
    items: [
      {
        icon: KeyRound,
        title: '模型与 API',
        desc: '配置你自己的 LLM 接口',
      },
      {
        icon: Database,
        title: '本地存储',
        desc: '图片以 Blob 保存在 IndexedDB',
      },
    ],
  },
  {
    title: '体验',
    items: [
      {
        icon: Palette,
        title: '外观',
        desc: '纯白极简 · 跟随系统深浅',
      },
      {
        icon: Bell,
        title: '通知',
        desc: '消息提醒偏好',
      },
    ],
  },
] as const

export function SettingsPage() {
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
                {section.items.map(({ icon: Icon, title, desc }, idx) => (
                  <button
                    key={title}
                    type="button"
                    className={`flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors active:bg-secondary ${
                      idx > 0 ? 'border-t border-border/80' : ''
                    }`}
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