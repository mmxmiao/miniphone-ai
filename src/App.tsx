import { useEffect, useRef } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'

import { MainLayout } from '@/components/shell/MainLayout'
import { applyAppearanceToDocument } from '@/lib/theme/appearance'
import { ApiSettingsPage } from '@/pages/ApiSettingsPage'
import { AppearanceSettingsPage } from '@/pages/AppearanceSettingsPage'
import { CharacterDetailPage } from '@/pages/CharacterDetailPage'
import { ChatPage } from '@/pages/ChatPage'
import { ContactsPage } from '@/pages/ContactsPage'
import { MessagesPage } from '@/pages/MessagesPage'
import { NewCharacterPage } from '@/pages/NewCharacterPage'
import { ProfileSettingsPage } from '@/pages/ProfileSettingsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { useChatStore } from '@/stores/chatStore'
import { useSettingsStore } from '@/stores/settingsStore'

function AssistantEntryPage() {
  const navigate = useNavigate()
  const hydrated = useChatStore((s) => s.hydrated)
  const startNewAssistantSession = useChatStore((s) => s.startNewAssistantSession)
  const startedRef = useRef(false)

  useEffect(() => {
    if (!hydrated || startedRef.current) return
    startedRef.current = true
    void startNewAssistantSession().then((id) => {
      navigate(`/chat/${id}`, { replace: true })
    })
  }, [hydrated, startNewAssistantSession, navigate])

  return null
}

function App() {
  const appearance = useSettingsStore((s) => s.appearance)

  // 启动时从 IndexedDB 读取 API 配置与会话数据
  useEffect(() => {
    void useSettingsStore.getState().load()
    void useChatStore.getState().hydrate()
  }, [])

  // 跟随系统深浅色切换
  useEffect(() => {
    applyAppearanceToDocument(appearance)
    if (appearance.colorScheme !== 'system' || typeof window === 'undefined') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyAppearanceToDocument(appearance)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [appearance])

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
        <Route path="/settings/appearance" element={<AppearanceSettingsPage />} />
        <Route path="/contacts/new" element={<NewCharacterPage />} />
        <Route path="/chat/assistant/new" element={<AssistantEntryPage />} />
        <Route path="/chat/:conversationId" element={<ChatPage />} />
        <Route path="/chat/:conversationId/info" element={<CharacterDetailPage />} />
        <Route path="*" element={<Navigate to="/messages" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
