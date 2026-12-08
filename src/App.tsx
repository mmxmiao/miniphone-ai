import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import { MainLayout } from '@/components/shell/MainLayout'
import { ApiSettingsPage } from '@/pages/ApiSettingsPage'
import { ChatPage } from '@/pages/ChatPage'
import { ContactsPage } from '@/pages/ContactsPage'
import { MessagesPage } from '@/pages/MessagesPage'
import { NewCharacterPage } from '@/pages/NewCharacterPage'
import { ProfileSettingsPage } from '@/pages/ProfileSettingsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { useChatStore } from '@/stores/chatStore'
import { useSettingsStore } from '@/stores/settingsStore'

function App() {
  // 启动时从 IndexedDB 读取 API 配置与会话数据
  useEffect(() => {
    void useSettingsStore.getState().load()
    void useChatStore.getState().hydrate()
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Navigate to="/messages" replace />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/contacts" element={<ContactsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="/settings/api" element={<ApiSettingsPage />} />
        <Route path="/settings/profile" element={<ProfileSettingsPage />} />
        <Route path="/contacts/new" element={<NewCharacterPage />} />
        <Route path="/chat/:conversationId" element={<ChatPage />} />
        <Route path="*" element={<Navigate to="/messages" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
