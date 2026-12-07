import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type AppViewportProps = {
  children: ReactNode
  className?: string
}

export function AppViewport({ children, className }: AppViewportProps) {
  return (
    <div
      className={cn(
        'flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground supports-[height:100dvh]:h-dvh',
        className,
      )}
    >
      {children}
    </div>
  )
}