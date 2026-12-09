import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { AssistantHistorySheet } from '@/components/chat/AssistantHistorySheet'
import { CharacterBranchesSheet } from '@/components/chat/CharacterBranchesSheet'
import { ChatWallpaperLayer } from '@/components/chat/ChatWallpaperLayer'
import { MessageActionSheet } from '@/components/chat/MessageActionSheet'
import type { DraftAction } from '@/components/chat/MessageBubble'
import { MessageList } from '@/components/chat/MessageList'
import { AppViewport } from '@/components/shell/AppViewport'
import {
  ChatComposer,
  type ChatComposerHandle,
} from '@/components/shell/ChatComposer'
import { ChatHeader } from '@/components/shell/ChatHeader'
import {
  ASSISTANT_ID,
  ASSISTANT_QUICK_STARTERS,
} from '@/lib/assistant/character'
import { hasActiveWallpaper } from '@/lib/theme/appearance'
import { formatAssistantSessionTitle } from '@/lib/utils'
import { useChatStore, type CreateBranchInput } from '@/stores/chatStore'
import { useSettingsStore } from '@/stores/settingsStore'
import type { CharacterDraft, ChatMessage, ChatMode } from '@/types/chat'

export function ChatPage() {
  const { conversationId = '' } = useParams()
  const navigate = useNavigate()
  const composerRef = useRef<ChatComposerHandle>(null)
  const [composerExpanded, setComposerExpanded] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [branchesOpen, setBranchesOpen] = useState(false)
  const [revealBehind, setRevealBehind] = useState(false)
  const [menuState, setMenuState] = useState<{
    messageId: string
    mode: 'menu' | 'edit'
  } | null>(null)

  const userProfile = useSettingsStore((s) => s.userProfile)
  const appearance = useSettingsStore((s) => s.appearance)
  const hydrated = useChatStore((s) => s.hydrated)
  const contacts = useChatStore((s) => s.contacts)
  const conversations = useChatStore((s) => s.conversations)
  const conversation = useMemo(
    () => conversations.find((c) => c.id === conversationId),
    [conversations, conversationId],
  )
  const contact = useMemo(
    () =>
      conversation
        ? contacts.find((c) => c.id === conversation.contactId)
        : undefined,
    [contacts, conversation],
  )
  const assistantSessions = useMemo(
    () => conversations.filter((c) => c.contactId === ASSISTANT_ID),
    [conversations],
  )
  const characterBranches = useMemo(
    () =>
      contact && !contact.isAssistant
        ? conversations.filter((c) => c.contactId === contact.id)
        : [],
    [conversations, contact],
  )
  // 尚未加载完成时为 undefined，避免先闪出空列表
  const messages = useChatStore((s) => s.messagesByConversation[conversationId])
  const hasMore = useChatStore((s) => s.hasMoreByConversation[conversationId] ?? false)
  const generating = useChatStore(
    (s) => s.generatingByConversation[conversationId] ?? false,
  )
  const freshDraftIds = useChatStore((s) => s.freshDraftIds)

  const openConversation = useChatStore((s) => s.openConversation)
  const closeConversation = useChatStore((s) => s.closeConversation)
  const loadOlderMessages = useChatStore((s) => s.loadOlderMessages)
  const sendMessage = useChatStore((s) => s.sendMessage)
  const continueStory = useChatStore((s) => s.continueStory)
  const retryMessage = useChatStore((s) => s.retryMessage)
  const regenerateMessage = useChatStore((s) => s.regenerateMessage)
  const editMessage = useChatStore((s) => s.editMessage)
  const deleteSingleMessage = useChatStore((s) => s.deleteSingleMessage)
  const rewindToMessage = useChatStore((s) => s.rewindToMessage)
  const stopGeneration = useChatStore((s) => s.stopGeneration)
  const switchMode = useChatStore((s) => s.switchMode)
  const createCharacterFromDraft = useChatStore((s) => s.createCharacterFromDraft)
  const openCharacterFromDraft = useChatStore((s) => s.openCharacterFromDraft)
  const startNewAssistantSession = useChatStore((s) => s.startNewAssistantSession)
  const deleteAssistantSession = useChatStore((s) => s.deleteAssistantSession)
  const createCharacterBranch = useChatStore((s) => s.createCharacterBranch)
  const deleteCharacterBranch = useChatStore((s) => s.deleteCharacterBranch)

  const hasConversation = Boolean(conversation)

  useEffect(() => {
    if (!hydrated) return
    if (!conversationId || !hasConversation) {
      if (conversationId === ASSISTANT_ID) {
        navigate('/chat/assistant/new', { replace: true })
      } else {
        navigate('/messages', { replace: true })
      }
      return
    }
    void openConversation(conversationId)
    return () => closeConversation(conversationId)
  }, [
    hydrated,
    conversationId,
    hasConversation,
    openConversation,
    closeConversation,
    navigate,
  ])

  const handleLoadOlder = useCallback(
    () => loadOlderMessages(conversationId),
    [loadOlderMessages, conversationId],
  )
  const handleRetry = useCallback(
    (messageId: string) => void retryMessage(conversationId, messageId),
    [retryMessage, conversationId],
  )
  const handleSwitchMode = useCallback(
    (mode: ChatMode) => void switchMode(conversationId, mode, 'button'),
    [switchMode, conversationId],
  )
  const handleDraftAction = useCallback(
    (messageId: string, draft: CharacterDraft, action: DraftAction) => {
      if (action === 'modify') {
        composerRef.current?.fillText(`请修改「${draft.name}」：`)
        return
      }
      if (action === 'create') {
        void createCharacterFromDraft(messageId)
        return
      }
      const mode: ChatMode = action === 'enter-scene' ? 'scene' : 'im'
      void openCharacterFromDraft(messageId, mode).then((targetId) => {
        if (targetId) navigate(`/chat/${targetId}`)
      })
    },
    [createCharacterFromDraft, openCharacterFromDraft, navigate],
  )

  const handleDismissComposer = useCallback(() => {
    composerRef.current?.closePanel()
  }, [])

  const handleOpenInfo = useCallback(() => {
    navigate(`/chat/${conversationId}/info`)
  }, [navigate, conversationId])

  const handleOpenHistory = useCallback(() => {
    composerRef.current?.closePanel()
    setHistoryOpen(true)
  }, [])

  const handleSelectAssistantSession = useCallback(
    (targetId: string) => {
      setHistoryOpen(false)
      if (targetId !== conversationId) {
        navigate(`/chat/${targetId}`, { replace: true })
      }
    },
    [conversationId, navigate],
  )

  const handleNewAssistantSession = useCallback(() => {
    setHistoryOpen(false)
    void startNewAssistantSession().then((nextId) => {
      if (nextId !== conversationId) {
        navigate(`/chat/${nextId}`, { replace: true })
      }
    })
  }, [startNewAssistantSession, conversationId, navigate])

  const handleDeleteAssistantSession = useCallback(
    (targetId: string) => {
      void deleteAssistantSession(targetId).then((fallbackId) => {
        if (fallbackId) {
          setHistoryOpen(false)
          if (fallbackId !== conversationId) {
            navigate(`/chat/${fallbackId}`, { replace: true })
          }
        }
      })
    },
    [deleteAssistantSession, conversationId, navigate],
  )

  const handleOpenBranches = useCallback(() => {
    composerRef.current?.closePanel()
    setBranchesOpen(true)
  }, [])

  const handleSelectBranch = useCallback(
    (branchId: string) => {
      setBranchesOpen(false)
      if (branchId !== conversationId) {
        navigate(`/chat/${branchId}`, { replace: true })
      }
    },
    [conversationId, navigate],
  )

  const handleCreateBranch = useCallback(
    (input: CreateBranchInput) => {
      if (!contact) return
      setBranchesOpen(false)
      void createCharacterBranch(contact.id, input).then((newId) => {
        if (newId) navigate(`/chat/${newId}`, { replace: true })
      })
    },
    [contact, createCharacterBranch, navigate],
  )

  const handleDeleteBranch = useCallback(
    (branchId: string) => {
      void deleteCharacterBranch(branchId).then((fallbackId) => {
        if (fallbackId) {
          setBranchesOpen(false)
          if (fallbackId !== conversationId) {
            navigate(`/chat/${fallbackId}`, { replace: true })
          }
        }
      })
    },
    [deleteCharacterBranch, conversationId, navigate],
  )

  const handlePickStarter = useCallback((prompt: string) => {
    composerRef.current?.fillText(prompt)
  }, [])

  const handleOpenMessageMenu = useCallback(
    (message: ChatMessage, mode: 'menu' | 'edit' = 'menu') => {
      composerRef.current?.closePanel()
      setMenuState({ messageId: message.id, mode })
    },
    [],
  )

  const handleRegenerate = useCallback(
    (messageId: string) => void regenerateMessage(conversationId, messageId),
    [regenerateMessage, conversationId],
  )

  const handleEditMessage = useCallback(
    (
      messageId: string,
      content: string,
      options?: { regenerate?: boolean },
    ) => void editMessage(conversationId, messageId, content, options),
    [editMessage, conversationId],
  )

  const handleDeleteMessage = useCallback(
    (messageId: string) => void deleteSingleMessage(conversationId, messageId),
    [deleteSingleMessage, conversationId],
  )

  const handleRewind = useCallback(
    (messageId: string) => void rewindToMessage(conversationId, messageId, false),
    [rewindToMessage, conversationId],
  )

  const selectedInfo = useMemo(() => {
    if (!menuState || !messages) return { message: null, trailingCount: 0 }
    const idx = messages.findIndex((m) => m.id === menuState.messageId)
    if (idx < 0) return { message: null, trailingCount: 0 }
    return {
      message: messages[idx],
      trailingCount: messages.length - 1 - idx,
    }
  }, [menuState, messages])

  if (!hydrated || !conversation || !contact) {
    return null
  }

  const isAssistant = Boolean(contact.isAssistant)
  const hasCustomCharacters = contacts.some((c) => !c.isAssistant)
  const showAssistantStarters =
    isAssistant && Boolean(messages && messages.length <= 1)
  const quickStarters = showAssistantStarters
    ? ASSISTANT_QUICK_STARTERS.filter(
        (item) => !item.requiresExistingCharacter || hasCustomCharacters,
      )
    : undefined

  let headerSubtitle: string | undefined
  if (isAssistant) {
    headerSubtitle =
      conversation.title ??
      formatAssistantSessionTitle(conversation.createdAt ?? conversation.updatedAt)
  } else if (
    characterBranches.length > 1 ||
    (conversation.title && conversation.title !== '主线')
  ) {
    headerSubtitle = `${conversation.title || '主线'} · ${contact.subtitle}`
  }

  const wallpaperActive = hasActiveWallpaper(
    appearance,
    contact.chatWallpaperImageId,
  )

  return (
    <AppViewport>
      <div className="relative flex min-h-0 flex-1 flex-col bg-background">
        <ChatWallpaperLayer
          appearance={appearance}
          overrideImageId={contact.chatWallpaperImageId}
        />
        <ChatHeader
          contact={contact}
          mode={conversation.mode}
          generating={generating}
          subtitleOverride={headerSubtitle}
          branchCount={characterBranches.length}
          revealBehind={!isAssistant && conversation.mode === 'im' && revealBehind}
          onToggleRevealBehind={
            !isAssistant ? () => setRevealBehind((v) => !v) : undefined
          }
          onOpenBranches={!isAssistant ? handleOpenBranches : undefined}
          onSwitchMode={handleSwitchMode}
          onOpenInfo={isAssistant ? undefined : handleOpenInfo}
          onOpenHistory={isAssistant ? handleOpenHistory : undefined}
        />
        {messages ? (
          <MessageList
            messages={messages}
            contact={contact}
            userProfile={userProfile}
            hasMore={hasMore}
            onLoadOlder={handleLoadOlder}
            onRetry={handleRetry}
            onDraftAction={isAssistant ? handleDraftAction : undefined}
            onOpenMessageMenu={handleOpenMessageMenu}
            freshDraftIds={freshDraftIds}
            revealBehind={!isAssistant && conversation.mode === 'im' && revealBehind}
            quickStarters={quickStarters}
            onPickStarter={handlePickStarter}
            transparentBackground={wallpaperActive}
            composerExpanded={composerExpanded}
            onDismissComposer={handleDismissComposer}
          />
        ) : (
          <div className="min-h-0 flex-1 bg-transparent" />
        )}
        <ChatComposer
          composerRef={composerRef}
          generating={generating}
          hideContinue={isAssistant}
          placeholder={isAssistant ? '说说你想创建的角色…' : '发消息…'}
          onSend={(payload) => void sendMessage(conversationId, payload)}
          onContinue={() => void continueStory(conversationId)}
          onStop={() => stopGeneration(conversationId)}
          onPanelOpenChange={setComposerExpanded}
          onOpenCharacter={isAssistant ? undefined : handleOpenInfo}
        />
        <MessageActionSheet
          message={selectedInfo.message}
          initialMode={menuState?.mode ?? 'menu'}
          trailingCount={selectedInfo.trailingCount}
          generating={generating}
          onClose={() => setMenuState(null)}
          onRegenerate={handleRegenerate}
          onEdit={handleEditMessage}
          onDelete={handleDeleteMessage}
          onRewind={handleRewind}
        />
        {isAssistant ? (
          <AssistantHistorySheet
            open={historyOpen}
            sessions={assistantSessions}
            currentConversationId={conversationId}
            onClose={() => setHistoryOpen(false)}
            onSelect={handleSelectAssistantSession}
            onNewSession={handleNewAssistantSession}
            onDelete={handleDeleteAssistantSession}
          />
        ) : (
          <CharacterBranchesSheet
            open={branchesOpen}
            contact={contact}
            branches={characterBranches}
            currentConversationId={conversationId}
            onClose={() => setBranchesOpen(false)}
            onSelectBranch={handleSelectBranch}
            onCreateBranch={handleCreateBranch}
            onDeleteBranch={handleDeleteBranch}
            onAskAssistantDirector={() => {
              setBranchesOpen(false)
              navigate('/chat/assistant/new')
            }}
          />
        )}
      </div>
    </AppViewport>
  )
}
