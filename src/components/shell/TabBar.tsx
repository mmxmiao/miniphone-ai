import { MessageCircle, Settings, Users } from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { cn } from '@/lib/utils'

const tabs = [
  { to: '/messages', label: '消息', icon: MessageCircle },
  { to: '/contacts', label: '联系人', icon: Users },
  { to: '/settings', label: '设置', icon: Settings },
] as const

export function TabBar() {
  return (
    <nav
      aria-label="主导航"
      className="shrink-0 border-t border-border/80 bg-background/88 backdrop-blur-2xl"
      style={{ paddingBottom: 'max(0.45rem, var(--safe-bottom))' }}
    >
      <div className="grid h-[58px] grid-cols-3 px-4">
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'relative flex flex-col items-center justify-center gap-1 text-[11px] transition-colors duration-200',
                isActive
                  ? 'font-semibold text-primary'
                  : 'font-medium text-muted-foreground/85 hover:text-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-200',
                    isActive && 'bg-secondary',
                  )}
                >
                  <Icon
                    className={cn(
                      'size-[19px]',
                      isActive ? 'stroke-[2.15]' : 'stroke-[1.7]',
                    )}
                  />
                </span>
                <span className="leading-none">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}