import { Outlet } from 'react-router-dom'

import { AppViewport } from '@/components/shell/AppViewport'
import { TabBar } from '@/components/shell/TabBar'

export function MainLayout() {
  return (
    <AppViewport>
      <div className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </div>
      <TabBar />
    </AppViewport>
  )
}