import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type PageHeaderProps = {
  title: string
  badge?: ReactNode
  trailing?: ReactNode
  className?: string
}

export function PageHeader({
  title,
  badge,
  trailing,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn('shrink-0 px-6 pb-4', className)}
      style={{ paddingTop: 'max(1.25rem, var(--safe-top))' }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="truncate text-[28px] leading-none font-bold tracking-[-0.03em] text-foreground">
            {title}
          </h1>
          {badge}
        </div>
        {trailing}
      </div>
    </header>
  )
}