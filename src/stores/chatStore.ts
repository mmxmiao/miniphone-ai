import { create } from 'zustand'

import {
  buildDemoContact,
  buildDemoConversation,
  buildDemoInitialMessages,
  buildDemoMoment,
  DEMO_CHARACTER_ID,
  DEMO_SEED_KEY,
  nextDemoMomentIndex,
  pickDemoReply,
  streamDemoText,
} from '@/data/demoCharacter'
import {
  ASSISTANT_CONTACT,
  ASSISTANT_ID,
  ASSISTANT_WELCOME_PREVIEW,
  buildAssistantConversation,
  buildAssistantWelcomeMessage,
  LEGACY_MOCK_CONVERSATION_IDS,
} from '@/data/seed'
import { requestChatCompletion } from '@/lib/api/openai'
import type { ApiErrorCode } from '@/lib/api/types'
import { searchCanonCharacter } from '@/lib/assistant/canonSearch'
import {
  ASSISTANT_TOOLS,
  buildAssistantRosterPrompt,
  matchCreateIntent,
  normalizeCharacterDraft,
  normalizeImGreeting,
  openingTextForContact,
  paletteForName,
  parseAssistantReply,
  type AssistantTurnEffects,
} from '@/lib/assistant/character'
import { modeSwitchText, parseModeCommand } from '@/lib/chat/mode'
import {
  parseImCompanionMeta,
  previewText,
  splitBubbles,
} from '@/lib/chat/text'
import { buildContextMessages } from '@/lib/context/build'
import { buildContinueTurn } from '@/lib/context/prompts'
import {
  countMessages,
  deleteContact,
  deleteConversation,
  deleteConversationMessages,
  deleteMessage,
  deleteMessagesFrom,
  getImageBlob,
  kvGet,
  kvSet,
  listContacts,
  listConversations,
  listMessages,
  listRecentMessages,
  putContact,
  putConversation,
  putMessage,
  putMessages,
  saveImageBlob,
} from '@/lib/db'
import { createId } from '@/lib/id'
import { blobToDataUrl } from '@/lib/image'
import { generateCharacterMoment, isMomentFresh } from '@/lib/moment/generate'
import { parseTavernCardFile } from '@/lib/tavern/card'
import { formatAssistantSessionTitle } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settingsStore'
import type {
  AlternateGreeting,
  AvatarPalette,
  CharacterDraft,
  CharacterMoment,
  ChatMessage,
  ChatMode,
  Contact,
  Conversation,
  MessageErrorCode,
  ModeSwitchBy,
  WorldBookEntry,
} from '@/types/chat'

/** 打开会话时首屏加载的消息条数，以及每次向上翻页的条数 */
export const PAGE_SIZE = 40
/** 组装 AI 上下文时最多回看多少条历史消息 */
const CONTEXT_HISTORY_LIMIT = 80
const ASSISTANT_MIGRATION_KEY = 'migrated:assistant-v1'

export type SendPayload = { content?: string; imageId?: string }

export type CreateCharacterInput = {
  name: string
  subtitle?: string
  bio?: string
  palette?: AvatarPalette
  avatarImageId?: string
  characterPrompt?: string
  imPrompt?: string
  scenePrompt?: string
  greeting?: string
  greetingScene?: string
  userPersonaOverride?: string
  enableUnsentDraft?: boolean
  enableBehindScene?: boolean
  worldBook?: WorldBookEntry[]
  alternateGreetings?: AlternateGreeting[]
  initialMode?: ChatMode
}

export type UpdateCharacterInput = {
  name?: string
  subtitle?: string
  bio?: string
  palette?: AvatarPalette
  /** 传 null 表示清除自定义图片头像，恢复色系头像 */
  avatarImageId?: string | null
  characterPrompt?: string
  imPrompt?: string
  scenePrompt?: string
  greeting?: string
  greetingScene?: string
  userPersonaOverride?: string
  enableUnsentDraft?: boolean
  enableBehindScene?: boolean
  worldBook?: WorldBookEntry[]
  alternateGreetings?: AlternateGreeting[]
  /** 传 null 表示清除角色专属壁纸，跟随全局壁纸 */
  chatWallpaperImageId?: string | null
}

export type CreateBranchInput = {
  title?: string
  mode?: ChatMode
  openingContent?: string
  userPersonaOverride?: string
}

export type RefreshMomentResult =
  | { ok: true; moment: CharacterMoment; cached: boolean }
  | { ok: false; error: string; notConfigured?: boolean }

interface ChatState {
  contacts: Contact[]
  conversations: Conversation[]
  /** 已加载到内存的消息窗口（按时间升序），key 为会话 id */
  messagesByConversation: Record<string, ChatMessage[]>
  /** 更早之前是否还有未加载的历史 */
  hasMoreByConversation: Record<string, boolean>
  /** 正在等待 AI 回复的会话 */
  generatingByConversation: Record<string, boolean>
  /** 本次会话中刚刚生成出「未发出心声」的消息 ID，用于触发一次性的闪现收起动效 */
  freshDraftIds: Record<string, boolean>
  activeConversationId: string | null
  hydrated: boolean
  /** false 表示 IndexedDB 不可用，数据只存在于本次会话内存中 */
  persistent: boolean

  hydrate: () => Promise<void>
  openConversation: (conversationId: string) => Promise<void>
  closeConversation: (conversationId: string) => void
  loadOlderMessages: (conversationId: string) => Promise<number>
  sendMessage: (conversationId: string, payload: SendPayload) => Promise<void>
  continueStory: (conversationId: string) => Promise<void>
  retryMessage: (conversationId: string, messageId: string) => Promise<void>
  regenerateMessage: (conversationId: string, messageId: string) => Promise<void>
  editMessage: (
    conversationId: string,
    messageId: string,
    content: string,
    options?: { regenerate?: boolean },
  ) => Promise<void>
  deleteSingleMessage: (conversationId: string, messageId: string) => Promise<void>
  rewindToMessage: (
    conversationId: string,
    messageId: string,
    includeTarget?: boolean,
  ) => Promise<void>
  stopGeneration: (conversationId: string) => void
  switchMode: (
    conversationId: string,
    mode: ChatMode,
    by?: ModeSwitchBy,
  ) => Promise<void>
  /** 手动新建角色，返回创建后的联系人 */
  createCharacter: (input: CreateCharacterInput) => Promise<Contact>
  /** 编辑已存在的自定义角色 */
  updateCharacter: (
    contactId: string,
    input: UpdateCharacterInput,
  ) => Promise<Contact | null>
  /** 清空某个会话的聊天记录（默认保留当前模式开场白） */
  clearConversation: (
    conversationId: string,
    options?: { keepOpening?: boolean },
  ) => Promise<void>
  /** 删除自定义角色及其会话与全部消息 */
  deleteCharacter: (contactId: string) => Promise<boolean>
  /** 获取或刷新某个角色的「此刻切片」（3 小时内默认读缓存，绝不后台偷跑） */
  refreshMoment: (
    contactId: string,
    options?: { force?: boolean; signal?: AbortSignal },
  ) => Promise<RefreshMomentResult>
  /** 从「此刻切片」直接进入线上私聊或推门切入线下剧情，返回会话 ID */
  enterChatFromMoment: (contactId: string, mode: ChatMode) => Promise<string | null>
  /** 将小助手会话中的角色草稿卡片落库为正式角色 */
  createCharacterFromDraft: (messageId: string) => Promise<Contact | null>
  /** 确保草稿角色已创建，切换到目标模式并补入对应开场白，返回会话 ID */
  openCharacterFromDraft: (
    messageId: string,
    mode: ChatMode,
  ) => Promise<string | null>
  /** 开启一段新的小助手会话（若存在未发送消息的空白会话则刷新复用） */
  startNewAssistantSession: () => Promise<string>
  /** 删除一条小助手历史会话；若删除了当前会话或最后一条会话，自动新建并返回新会话 ID */
  deleteAssistantSession: (conversationId: string) => Promise<string | null>
  /** 从酒馆 PNG / JSON 角色卡一键导入新角色，返回角色与初始会话 ID */
  importCharacterFromCard: (
    file: File,
  ) => Promise<{ contact: Contact; conversationId: string }>
  /** 为同一个角色开启一条新的平行宇宙（IF 线 / 新存档），返回新会话 ID */
  createCharacterBranch: (
    contactId: string,
    input?: CreateBranchInput,
  ) => Promise<string | null>
  /** 更新平行宇宙存档标题或本线专属「我的身份」 */
  updateCharacterBranch: (
    conversationId: string,
    patch: { title?: string; userPersonaOverride?: string },
  ) => Promise<void>
  /** 删除角色的一条平行宇宙存档；若删除当前存档或最后一条存档，返回回退/重置后的会话 ID */
  deleteCharacterBranch: (conversationId: string) => Promise<string | null>
}

/* --------------------------------- 内部工具 --------------------------------- */

const controllers = new Map<string, AbortController>()
const olderLoading = new Set<string>()
const creatingDrafts = new Set<string>()
let hydratePromise: Promise<void> | null = null

/** 持久化失败不应打断聊天，只记录日志 */
function persist(task: Promise<unknown>, label: string): void {
  task.catch((error) => console.error(`[miniphone-ai] ${label}失败`, error))
}

function sortConversations(list: Conversation[]): Conversation[] {
  return [...list].sort((a, b) => b.updatedAt - a.updatedAt)
}

function toMessageErrorCode(code: ApiErrorCode): MessageErrorCode {
  switch (code) {
    case 'network':
    case 'http':
    case 'timeout':
    case 'empty':
      return code
    default:
      return 'unknown'
  }
}

/** 摘要：线上模式取最后一个气泡，其余取整段 */
function conversationPreview(message: ChatMessage): string {
  if (message.kind === 'characterDraft' && message.characterDraft) {
    return `[角色草稿] ${message.characterDraft.name}`
  }
  if (message.kind === 'assistantAction' && message.assistantAction) {
    return message.assistantAction.type === 'scene_launched'
      ? `[新剧情] ${message.assistantAction.title}`
      : `[已调教] ${message.assistantAction.contactName}`
  }
  if (message.kind === 'text' && message.channel === 'im') {
    const bubbles = splitBubbles(message.content)
    return bubbles[bubbles.length - 1] ?? message.content.trim()
  }
  return previewText(message)
}

async function resolveImageDataUrl(imageId: string): Promise<string | undefined> {
  try {
    const blob = await getImageBlob(imageId)
    return blob ? await blobToDataUrl(blob) : undefined
  } catch {
    return undefined
  }
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw || '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

/* ----------------------------------- store ---------------------------------- */

export const useChatStore = create<ChatState>((set, get) => {
  /** 保证同一会话内 createdAt 严格递增，消息顺序稳定 */
  function nextTimestamp(conversationId: string): number {
    const list = get().messagesByConversation[conversationId]
    const last = list?.length ? list[list.length - 1].createdAt : 0
    return Math.max(Date.now(), last + 1)
  }

  function getConversation(conversationId: string): Conversation | undefined {
    return get().conversations.find((c) => c.id === conversationId)
  }

  function getLatestConversationForContact(
    contactId: string,
  ): Conversation | undefined {
    const matches = get().conversations.filter((c) => c.contactId === contactId)
    if (matches.length === 0) return undefined
    return [...matches].sort((a, b) => b.updatedAt - a.updatedAt)[0]
  }

  function getContactById(contactId: string): Contact | undefined {
    return get().contacts.find((c) => c.id === contactId)
  }

  /** 按精确 id 或角色名匹配已有自定义角色（兼容部分模型误传名字） */
  function resolveCustomContact(idOrName: string): Contact | undefined {
    const needle = idOrName.trim()
    if (!needle) return undefined
    const custom = get().contacts.filter((c) => !c.isAssistant)
    return (
      custom.find((c) => c.id === needle) ??
      custom.find((c) => c.name === needle) ??
      custom.find((c) => c.name.includes(needle) || needle.includes(c.name))
    )
  }

  function appendMessages(conversationId: string, added: ChatMessage[]) {
    set((state) => ({
      messagesByConversation: {
        ...state.messagesByConversation,
        [conversationId]: [
          ...(state.messagesByConversation[conversationId] ?? []),
          ...added,
        ],
      },
    }))
  }

  function patchMessage(
    conversationId: string,
    messageId: string,
    patch: Partial<ChatMessage>,
  ) {
    set((state) => ({
      messagesByConversation: {
        ...state.messagesByConversation,
        [conversationId]: (state.messagesByConversation[conversationId] ?? []).map(
          (m) => (m.id === messageId ? { ...m, ...patch } : m),
        ),
      },
    }))
  }

  function removeMessage(conversationId: string, messageId: string) {
    set((state) => ({
      messagesByConversation: {
        ...state.messagesByConversation,
        [conversationId]: (state.messagesByConversation[conversationId] ?? []).filter(
          (m) => m.id !== messageId,
        ),
      },
    }))
  }

  function patchConversation(
    conversationId: string,
    patch: (conversation: Conversation) => Conversation,
  ): Conversation | undefined {
    let updated: Conversation | undefined
    set((state) => ({
      conversations: sortConversations(
        state.conversations.map((c) => {
          if (c.id !== conversationId) return c
          updated = patch(c)
          return updated
        }),
      ),
    }))
    if (updated) persist(putConversation(updated), '保存会话')
    return updated
  }

  function setGenerating(conversationId: string, value: boolean) {
    set((state) => {
      const next = { ...state.generatingByConversation }
      if (value) next[conversationId] = true
      else delete next[conversationId]
      return { generatingByConversation: next }
    })
  }

  /** AI 一轮回复结束后，更新会话摘要与未读 */
  function touchConversationWithReply(conversationId: string, message: ChatMessage) {
    const isActive = get().activeConversationId === conversationId
    patchConversation(conversationId, (c) => ({
      ...c,
      lastMessage: conversationPreview(message) || c.lastMessage,
      updatedAt: message.createdAt,
      unread: isActive ? 0 : c.unread + 1,
    }))
  }

  /** 删除/编辑/回溯后，根据当前最新一条非系统消息重算会话预览 */
  function syncConversationSummary(conversationId: string) {
    const list = get().messagesByConversation[conversationId] ?? []
    let latest: ChatMessage | undefined
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const m = list[i]
      if (m.kind !== 'modeSwitch' && m.status !== 'error') {
        latest = m
        break
      }
    }
    patchConversation(conversationId, (c) => ({
      ...c,
      lastMessage: latest ? conversationPreview(latest) : '',
      updatedAt: latest ? latest.createdAt : c.updatedAt,
    }))
  }

  function markFreshDraft(messageId: string) {
    set((state) => {
      if (state.freshDraftIds[messageId]) return state
      return { freshDraftIds: { ...state.freshDraftIds, [messageId]: true } }
    })
  }

  function failWithError(
    conversationId: string,
    placeholder: ChatMessage,
    code: MessageErrorCode,
    error: string,
    partial: string,
    transientTurn: string | undefined,
  ) {
    const failed: ChatMessage = {
      ...placeholder,
      content: partial,
      status: 'error',
      errorCode: code,
      errorMessage: error,
      transientTurn,
    }
    patchMessage(conversationId, placeholder.id, failed)
    persist(putMessage(failed), '保存失败消息')
  }

  /** 创建正式角色 + 会话 + 开场白，写入内存与 IndexedDB */
  async function persistNewCharacter(
    input: CreateCharacterInput,
  ): Promise<Contact> {
    const now = Date.now()
    const id = `char-${createId().slice(0, 8)}`
    const name = input.name.trim() || '未命名角色'
    const characterPrompt = (input.characterPrompt ?? '').trim()
    const imPrompt = (input.imPrompt ?? '').trim()
    const scenePrompt = (input.scenePrompt ?? '').trim()
    const greeting = normalizeImGreeting(input.greeting ?? '') || `嗨，我是${name}`
    const greetingScene = (input.greetingScene ?? '').trim() || greeting
    const mode: ChatMode = input.initialMode ?? 'im'

    const contact: Contact = {
      id,
      name,
      subtitle: (input.subtitle ?? '').trim() || '自定义角色',
      bio:
        (input.bio ?? '').trim() ||
        characterPrompt.replace(/\s+/g, ' ').slice(0, 48) ||
        '由你创建的新角色',
      palette: input.palette ?? paletteForName(name),
      avatarImageId: input.avatarImageId,
      online: true,
      characterPrompt,
      imPrompt,
      scenePrompt,
      greeting,
      greetingScene,
      userPersonaOverride: (input.userPersonaOverride ?? '').trim() || undefined,
      enableUnsentDraft: input.enableUnsentDraft ?? true,
      enableBehindScene: input.enableBehindScene ?? true,
      ...(input.worldBook && input.worldBook.length > 0
        ? { worldBook: input.worldBook }
        : {}),
      ...(input.alternateGreetings && input.alternateGreetings.length > 0
        ? { alternateGreetings: input.alternateGreetings }
        : {}),
      createdAt: now,
    }

    const openingText = openingTextForContact(contact, mode)
    const openingMessage: ChatMessage = {
      id: createId(),
      conversationId: id,
      role: 'assistant',
      kind: 'text',
      content: openingText,
      channel: mode,
      createdAt: now,
      status: 'done',
    }

    const conversation: Conversation = {
      id,
      contactId: id,
      title: '主线',
      createdAt: now,
      lastMessage: conversationPreview(openingMessage),
      updatedAt: now,
      unread: 0,
      mode,
    }

    set((state) => ({
      contacts: [
        ASSISTANT_CONTACT,
        contact,
        ...state.contacts.filter((c) => !c.isAssistant),
      ],
      conversations: sortConversations([conversation, ...state.conversations]),
      messagesByConversation: {
        ...state.messagesByConversation,
        [id]: [openingMessage],
      },
      hasMoreByConversation: {
        ...state.hasMoreByConversation,
        [id]: false,
      },
    }))

    await Promise.all([
      putContact(contact),
      putConversation(conversation),
      putMessage(openingMessage),
    ]).catch((error) => console.error('[miniphone-ai] 保存新角色失败', error))

    return contact
  }

  function findLoadedMessageById(messageId: string): ChatMessage | undefined {
    const all = get().messagesByConversation
    for (const list of Object.values(all)) {
      const found = list.find((m) => m.id === messageId)
      if (found) return found
    }
    return undefined
  }

  /** 将指定草稿消息标记为已创建并持久化 */
  async function markDraftCreated(
    conversationId: string,
    messageId: string,
    contact: Contact,
  ): Promise<void> {
    const existing = get().messagesByConversation[conversationId]?.find(
      (m) => m.id === messageId,
    )
    if (!existing || !existing.characterDraft) return
    const updatedDraft: CharacterDraft = {
      ...existing.characterDraft,
      status: 'created',
      contactId: contact.id,
    }
    const updatedMessage: ChatMessage = {
      ...existing,
      characterDraft: updatedDraft,
    }
    patchMessage(conversationId, messageId, { characterDraft: updatedDraft })
    await putMessage(updatedMessage).catch((error) =>
      console.error('[miniphone-ai] 更新草稿状态失败', error),
    )
  }

  /** 找出当前小助手会话里最近一条待确认草稿 */
  function findLatestPendingDraftMessage(
    conversationId: string,
  ): ChatMessage | undefined {
    const list = get().messagesByConversation[conversationId] ?? []
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const m = list[i]
      if (
        m.kind === 'characterDraft' &&
        m.characterDraft &&
        m.characterDraft.status !== 'created'
      ) {
        return m
      }
    }
    return undefined
  }

  function lastUserText(conversationId: string): string {
    const list = get().messagesByConversation[conversationId] ?? []
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const m = list[i]
      if (m.role === 'user' && m.content.trim()) return m.content.trim()
    }
    return ''
  }

  /** 向 AI 发起一轮生成：占位 → 组装上下文 → 请求 → 回显 → 落库 */
  async function generateReply(conversationId: string, transientTurn?: string) {
    if (get().generatingByConversation[conversationId]) return

    const conversation = getConversation(conversationId)
    const contact = conversation ? getContactById(conversation.contactId) : undefined
    if (!conversation || !contact) return

    const isAssistant = Boolean(contact.isAssistant)
    const mode: ChatMode = isAssistant ? 'im' : conversation.mode
    const placeholder: ChatMessage = {
      id: createId(),
      conversationId,
      role: 'assistant',
      kind: 'text',
      content: '',
      channel: mode,
      createdAt: nextTimestamp(conversationId),
      status: 'streaming',
    }

    const settings = useSettingsStore.getState()
    const config = settings.apiConfig
    const userProfile = settings.userProfile
    const timeAwareness = settings.chatPreferences.timeAwareness
    const allowUnsentDraft =
      !isAssistant && mode === 'im' && contact.enableUnsentDraft !== false
    const allowBehindScene =
      !isAssistant && mode === 'im' && contact.enableBehindScene !== false
    const parseImMeta = allowUnsentDraft || allowBehindScene
    if (!config) {
      // 内置示范角色在未配置 API 时，提供丝滑的免 Key 剧本流式体验
      if (contact.isDemo || contact.id === DEMO_CHARACTER_ID) {
        appendMessages(conversationId, [placeholder])
        setGenerating(conversationId, true)
        const demoController = new AbortController()
        controllers.set(conversationId, demoController)
        try {
          const currentHistory = get().messagesByConversation[conversationId] ?? []
          const scripted = pickDemoReply(mode, currentHistory)
          await new Promise((resolve) => setTimeout(resolve, 420))
          if (demoController.signal.aborted) {
            removeMessage(conversationId, placeholder.id)
            return
          }
          if (allowBehindScene && scripted.behindScene) {
            patchMessage(conversationId, placeholder.id, {
              behindScene: scripted.behindScene,
            })
          }
          if (allowUnsentDraft && scripted.unsentDraft) {
            markFreshDraft(placeholder.id)
            patchMessage(conversationId, placeholder.id, {
              unsentDraft: scripted.unsentDraft,
            })
            await new Promise((resolve) => setTimeout(resolve, 460))
          }
          const completed = await streamDemoText(
            scripted.content,
            (visible) =>
              patchMessage(conversationId, placeholder.id, { content: visible }),
            demoController.signal,
          )
          if (!completed) {
            const latestText =
              get().messagesByConversation[conversationId]?.find(
                (m) => m.id === placeholder.id,
              )?.content ?? ''
            if (!latestText) {
              removeMessage(conversationId, placeholder.id)
              return
            }
            const stopped: ChatMessage = {
              ...placeholder,
              content: latestText,
              behindScene: allowBehindScene ? scripted.behindScene : undefined,
              unsentDraft: allowUnsentDraft ? scripted.unsentDraft : undefined,
              status: 'done',
            }
            patchMessage(conversationId, placeholder.id, stopped)
            persist(putMessage(stopped), '保存体验回复')
            touchConversationWithReply(conversationId, stopped)
            return
          }
          const done: ChatMessage = {
            ...placeholder,
            content: scripted.content,
            behindScene: allowBehindScene ? scripted.behindScene : undefined,
            unsentDraft: allowUnsentDraft ? scripted.unsentDraft : undefined,
            status: 'done',
            createdAt: Math.max(placeholder.createdAt, Date.now()),
          }
          patchMessage(conversationId, placeholder.id, done)
          persist(putMessage(done), '保存体验回复')
          if (conversation.pendingMoment) {
            patchConversation(conversationId, (c) => ({
              ...c,
              pendingMoment: undefined,
            }))
          }
          touchConversationWithReply(conversationId, done)
        } finally {
          controllers.delete(conversationId)
          setGenerating(conversationId, false)
        }
        return
      }

      appendMessages(conversationId, [placeholder])
      failWithError(
        conversationId,
        placeholder,
        'not_configured',
        '还没有配置 API，请先到「设置 → 模型与 API」选一个服务商粘贴 Key。',
        '',
        transientTurn,
      )
      return
    }

    appendMessages(conversationId, [placeholder])
    setGenerating(conversationId, true)
    const controller = new AbortController()
    controllers.set(conversationId, controller)

    const effects: AssistantTurnEffects = {
      draft: null,
      createRequested: false,
      actionCard: null,
    }

    try {
      const history = await listRecentMessages(
        conversationId,
        CONTEXT_HISTORY_LIMIT,
      ).catch(
        () =>
          get().messagesByConversation[conversationId]?.slice(
            -CONTEXT_HISTORY_LIMIT,
          ) ?? [],
      )
      const messages = await buildContextMessages({
        contact,
        mode,
        config,
        userProfile,
        pendingMoment: conversation.pendingMoment,
        branchPersonaOverride: conversation.userPersonaOverride,
        timeAwareness,
        assistantRosterPrompt: isAssistant
          ? buildAssistantRosterPrompt(get().contacts, get().conversations)
          : undefined,
        history: history.filter((m) => m.id !== placeholder.id),
        transientTurn,
        resolveImage: resolveImageDataUrl,
      })

      if (controller.signal.aborted) {
        removeMessage(conversationId, placeholder.id)
        return
      }

      const result = await requestChatCompletion(config, messages, {
        signal: controller.signal,
        onDelta: (visibleText) => {
          if (parseImMeta) {
            const parsed = parseImCompanionMeta(visibleText)
            if (allowUnsentDraft && parsed.draft) markFreshDraft(placeholder.id)
            patchMessage(conversationId, placeholder.id, {
              content: parsed.content,
              behindScene: allowBehindScene ? parsed.behindScene : undefined,
              unsentDraft: allowUnsentDraft ? parsed.draft : undefined,
            })
          } else {
            patchMessage(conversationId, placeholder.id, { content: visibleText })
          }
        },
        ...(isAssistant
          ? {
              tools: ASSISTANT_TOOLS,
              onToolCall: async (name, argsRaw) => {
                if (name === 'search_canon_character') {
                  const args = parseJsonObject(argsRaw)
                  const characterName = String(args?.characterName ?? '').trim()
                  const workName =
                    typeof args?.workName === 'string' ? args.workName : undefined
                  const extraKeywords =
                    typeof args?.extraKeywords === 'string'
                      ? args.extraKeywords
                      : undefined
                  const searchRes = await searchCanonCharacter({
                    characterName,
                    workName,
                    extraKeywords,
                    config,
                    signal: controller.signal,
                  })
                  return searchRes.dossier
                }
                if (name === 'submit_character_draft') {
                  const args = parseJsonObject(argsRaw)
                  const draft = normalizeCharacterDraft(args)
                  if (!draft) {
                    return '草稿缺少必填字段：请至少提供 name、characterPrompt、greeting、greetingScene。'
                  }
                  effects.draft = draft
                  return `草稿「${draft.name}」已登记并将在界面渲染卡片。请对用户做简短说明，不要在正文里重复整份设定或输出 JSON。`
                }
                if (name === 'confirm_character_create') {
                  effects.createRequested = true
                  return '已收到确认创建请求，应用会立即创建该角色。请简短回应用户。'
                }
                if (name === 'update_existing_character') {
                  const args = parseJsonObject(argsRaw)
                  const target = resolveCustomContact(
                    String(args?.contactId ?? args?.name ?? ''),
                  )
                  if (!target) {
                    return '没有找到对应的已有角色，请核对名录里的准确 contactId 后再试。'
                  }
                  const summary =
                    typeof args?.changeSummary === 'string' && args.changeSummary.trim()
                      ? args.changeSummary.trim().slice(0, 80)
                      : `已更新「${target.name}」的角色设定`
                  const updatePayload: UpdateCharacterInput = {}
                  if (typeof args?.subtitle === 'string') {
                    updatePayload.subtitle = args.subtitle
                  }
                  if (typeof args?.bio === 'string') {
                    updatePayload.bio = args.bio
                  }
                  if (typeof args?.characterPrompt === 'string') {
                    updatePayload.characterPrompt = args.characterPrompt
                  }
                  if (typeof args?.imPrompt === 'string') {
                    updatePayload.imPrompt = args.imPrompt
                  }
                  if (typeof args?.scenePrompt === 'string') {
                    updatePayload.scenePrompt = args.scenePrompt
                  }
                  if (typeof args?.userPersonaOverride === 'string') {
                    updatePayload.userPersonaOverride = args.userPersonaOverride
                  }
                  await get().updateCharacter(target.id, updatePayload)
                  const latestConv = getLatestConversationForContact(target.id)
                  effects.actionCard = {
                    type: 'character_updated',
                    contactId: target.id,
                    conversationId: latestConv?.id,
                    contactName: target.name,
                    title: `已调教「${target.name}」`,
                    summary,
                    targetMode: latestConv?.mode ?? 'im',
                  }
                  return `已成功更新「${target.name}」的设定并渲染结果卡片。请用自然口语简短告诉用户改了哪里，不要重复整段 Prompt。`
                }
                if (name === 'create_parallel_branch') {
                  const args = parseJsonObject(argsRaw)
                  const target = resolveCustomContact(
                    String(args?.contactId ?? args?.name ?? ''),
                  )
                  if (!target) {
                    return '没有找到对应的已有角色，请核对名录里的准确 contactId 后再试。'
                  }
                  const branchTitle =
                    typeof args?.branchTitle === 'string' && args.branchTitle.trim()
                      ? args.branchTitle.trim().slice(0, 24)
                      : '平行 IF 线'
                  const branchMode: ChatMode =
                    args?.mode === 'im' ? 'im' : 'scene'
                  const openingContent =
                    typeof args?.openingContent === 'string'
                      ? args.openingContent.trim()
                      : ''
                  if (!openingContent) {
                    return '缺少 openingContent 开场白，请补充后再调用。'
                  }
                  const branchPersona =
                    typeof args?.userPersonaOverride === 'string'
                      ? args.userPersonaOverride.trim()
                      : undefined
                  const newConvId = await get().createCharacterBranch(target.id, {
                    title: branchTitle,
                    mode: branchMode,
                    openingContent,
                    userPersonaOverride: branchPersona,
                  })
                  if (!newConvId) {
                    return '创建平行存档失败。'
                  }
                  effects.actionCard = {
                    type: 'branch_created',
                    contactId: target.id,
                    conversationId: newConvId,
                    contactName: target.name,
                    title: branchTitle,
                    summary: `已为「${target.name}」新开平行存档（原主线完整保留）`,
                    preview: openingContent.slice(0, 96),
                    targetMode: branchMode,
                  }
                  return `已为「${target.name}」创建新的平行宇宙存档「${branchTitle}」并渲染直达卡片。请简短回应用户。`
                }
                if (name === 'launch_scene_event') {
                  const args = parseJsonObject(argsRaw)
                  const target = resolveCustomContact(
                    String(args?.contactId ?? args?.name ?? ''),
                  )
                  if (!target) {
                    return '没有找到对应的已有角色，请核对名录里的准确 contactId 后再试。'
                  }
                  const title =
                    typeof args?.title === 'string' && args.title.trim()
                      ? args.title.trim().slice(0, 24)
                      : `${target.name}的新剧情`
                  const location =
                    typeof args?.location === 'string' && args.location.trim()
                      ? args.location.trim().slice(0, 24)
                      : '新场景'
                  const openingScene =
                    typeof args?.openingScene === 'string'
                      ? args.openingScene.trim()
                      : ''
                  if (!openingScene) {
                    return '缺少 openingScene 开场旁白，请补充电影感开场描写后重新调用。'
                  }
                  const innerThought =
                    typeof args?.innerThought === 'string' && args.innerThought.trim()
                      ? args.innerThought.trim().slice(0, 60)
                      : '不知道你会怎么接这一步。'

                  const targetConv = getLatestConversationForContact(target.id)
                  if (!targetConv) {
                    return '目标角色会话不存在。'
                  }

                  const now = Date.now()
                  const moment: CharacterMoment = {
                    id: createId(),
                    contactId: target.id,
                    location,
                    scene: openingScene,
                    innerThought,
                    generatedAt: now,
                  }

                  // 更新目标角色的此刻切片，并把会话切进剧情模式写入开场旁白
                  const updatedContact: Contact = {
                    ...target,
                    latestMoment: moment,
                  }
                  set((state) => ({
                    contacts: state.contacts.map((c) =>
                      c.id === target.id ? updatedContact : c,
                    ),
                  }))
                  persist(putContact(updatedContact), '同步导演场景到角色切片')

                  await get().openConversation(targetConv.id)
                  // 恢复当前激活会话为小助手，避免误清未读
                  set({ activeConversationId: conversationId })
                  if (getConversation(targetConv.id)?.mode !== 'scene') {
                    await get().switchMode(targetConv.id, 'scene', 'button')
                  }
                  const sceneMessage: ChatMessage = {
                    id: createId(),
                    conversationId: targetConv.id,
                    role: 'assistant',
                    kind: 'text',
                    content: openingScene,
                    channel: 'scene',
                    createdAt: nextTimestamp(targetConv.id),
                    status: 'done',
                  }
                  appendMessages(targetConv.id, [sceneMessage])
                  persist(putMessage(sceneMessage), '保存导演开场剧情')
                  patchConversation(targetConv.id, (c) => ({
                    ...c,
                    mode: 'scene',
                    lastMessage: conversationPreview(sceneMessage),
                    updatedAt: sceneMessage.createdAt,
                    pendingMoment: moment,
                  }))

                  effects.actionCard = {
                    type: 'scene_launched',
                    contactId: target.id,
                    conversationId: targetConv.id,
                    contactName: target.name,
                    title,
                    summary: `已为「${target.name}」切入剧情模式并布置好开场`,
                    location,
                    preview: openingScene.slice(0, 96),
                    targetMode: 'scene',
                  }
                  return `已为「${target.name}」布置好剧本「${title}」并在界面渲染直达卡片。请简短俏皮地回应用户，引导点卡片推门入戏。`
                }
                return `未知工具：${name}`
              },
            }
          : {}),
      })

      if (result.ok) {
        if (isAssistant) {
          const parsed = parseAssistantReply(result.text, effects)
          const done: ChatMessage = {
            ...placeholder,
            kind: parsed.draft
              ? 'characterDraft'
              : parsed.actionCard
                ? 'assistantAction'
                : 'text',
            content: parsed.text,
            characterDraft: parsed.draft ?? undefined,
            assistantAction: parsed.actionCard ?? undefined,
            status: 'done',
            createdAt: Math.max(placeholder.createdAt, Date.now()),
          }
          patchMessage(conversationId, placeholder.id, done)
          persist(putMessage(done), '保存小助手回复')
          touchConversationWithReply(conversationId, done)

          // 若用户口头确认创建，或模型显式调用 confirm_character_create，自动入库
          const shouldAutoCreate =
            parsed.createRequested || matchCreateIntent(lastUserText(conversationId))
          if (shouldAutoCreate) {
            const targetMsg = parsed.draft
              ? done
              : findLatestPendingDraftMessage(conversationId)
            if (targetMsg) {
              await get().createCharacterFromDraft(targetMsg.id)
            }
          }
          return
        }

        const parsedMeta = parseImMeta
          ? parseImCompanionMeta(result.text)
          : {
              content: result.text,
              draft: undefined,
              behindScene: undefined,
              pendingTag: false,
            }
        const finalDraft = allowUnsentDraft ? parsedMeta.draft : undefined
        const finalBehind = allowBehindScene ? parsedMeta.behindScene : undefined
        if (finalDraft) markFreshDraft(placeholder.id)
        const finalContent =
          parsedMeta.content ||
          (finalDraft || finalBehind ? '…' : result.text)

        const done: ChatMessage = {
          ...placeholder,
          content: finalContent,
          behindScene: finalBehind,
          unsentDraft: finalDraft,
          status: 'done',
          createdAt: Math.max(placeholder.createdAt, Date.now()),
        }
        patchMessage(conversationId, placeholder.id, done)
        persist(putMessage(done), '保存回复')
        if (conversation.pendingMoment) {
          patchConversation(conversationId, (c) => ({
            ...c,
            pendingMoment: undefined,
          }))
        }
        touchConversationWithReply(conversationId, done)
        return
      }

      if (result.code === 'aborted') {
        const rawPartial = result.partial ?? ''
        const parsedPartial = parseImMeta
          ? parseImCompanionMeta(rawPartial)
          : {
              content: rawPartial,
              draft: undefined,
              behindScene: undefined,
              pendingTag: false,
            }
        const partialDraft = allowUnsentDraft ? parsedPartial.draft : undefined
        const partialBehind = allowBehindScene
          ? parsedPartial.behindScene
          : undefined
        if (!parsedPartial.content && !partialDraft && !partialBehind) {
          removeMessage(conversationId, placeholder.id)
          return
        }
        const stopped: ChatMessage = {
          ...placeholder,
          content: parsedPartial.content || '…',
          behindScene: partialBehind,
          unsentDraft: partialDraft,
          status: 'done',
        }
        patchMessage(conversationId, placeholder.id, stopped)
        persist(putMessage(stopped), '保存回复')
        touchConversationWithReply(conversationId, stopped)
        return
      }

      const errorPartial = parseImMeta
        ? parseImCompanionMeta(result.partial ?? '').content
        : (result.partial ?? '')
      failWithError(
        conversationId,
        placeholder,
        toMessageErrorCode(result.code),
        result.error,
        errorPartial,
        transientTurn,
      )
    } catch (error) {
      console.error('[miniphone-ai] 生成回复出错', error)
      failWithError(
        conversationId,
        placeholder,
        'unknown',
        error instanceof Error ? error.message : '生成回复时出现未知错误',
        '',
        transientTurn,
      )
    } finally {
      controllers.delete(conversationId)
      setGenerating(conversationId, false)
    }
  }

  return {
    contacts: [ASSISTANT_CONTACT],
    conversations: [],
    messagesByConversation: {},
    hasMoreByConversation: {},
    generatingByConversation: {},
    freshDraftIds: {},
    activeConversationId: null,
    hydrated: false,
    persistent: true,

    hydrate: () => {
      if (hydratePromise) return hydratePromise
      hydratePromise = (async () => {
        try {
          const migrated = await kvGet<boolean>(ASSISTANT_MIGRATION_KEY)
          if (!migrated) {
            await Promise.all(
              LEGACY_MOCK_CONVERSATION_IDS.flatMap((id) => [
                deleteConversation(id),
                deleteConversationMessages(id),
              ]),
            )
            await kvSet(ASSISTANT_MIGRATION_KEY, true)
          }

          const [customContacts, existingConversations] = await Promise.all([
            listContacts(),
            listConversations(),
          ])

          let allCustomContacts = [...customContacts]
          let conversations = existingConversations.filter(
            (c) =>
              c.contactId === ASSISTANT_ID ||
              allCustomContacts.some((contact) => contact.id === c.contactId),
          )

          // 首次启动且用户尚未自建任何角色时，内置 1 位免 API 示范体验角色（可随时删除，不重复生成）
          const demoSeeded = await kvGet<boolean>(DEMO_SEED_KEY)
          if (!demoSeeded && allCustomContacts.length === 0) {
            const demoNow = Date.now()
            const demoContact = buildDemoContact(demoNow)
            const demoConv = buildDemoConversation(demoNow)
            const demoMsgs = buildDemoInitialMessages(demoNow)
            await Promise.all([
              putContact(demoContact),
              putConversation(demoConv),
              putMessages(demoMsgs),
              kvSet(DEMO_SEED_KEY, true),
            ])
            allCustomContacts = [demoContact]
            conversations = [demoConv, ...conversations]
          } else if (!demoSeeded) {
            await kvSet(DEMO_SEED_KEY, true)
          }

          // 确保内置「我的小助手」至少存在一个会话，并为历史会话补齐标题
          const assistantConvs = conversations.filter(
            (c) => c.contactId === ASSISTANT_ID,
          )
          if (assistantConvs.length === 0) {
            const now = Date.now()
            const assistantConv = buildAssistantConversation(now, { isDraft: true })
            await Promise.all([
              putConversation(assistantConv),
              putMessage(buildAssistantWelcomeMessage(now, assistantConv.id)),
            ])
            conversations = [assistantConv, ...conversations]
          } else {
            conversations = await Promise.all(
              conversations.map(async (conv) => {
                if (conv.contactId !== ASSISTANT_ID) return conv
                let next = conv
                let changed = false
                if (!next.title) {
                  const ts = next.createdAt ?? next.updatedAt
                  next = {
                    ...next,
                    createdAt: ts,
                    title: formatAssistantSessionTitle(ts),
                  }
                  changed = true
                }
                if (next.id === ASSISTANT_ID && next.isDraft === undefined) {
                  const msgCount = await countMessages(next.id)
                  if (msgCount === 0) {
                    await putMessage(
                      buildAssistantWelcomeMessage(next.updatedAt, next.id),
                    )
                    next = { ...next, isDraft: true }
                    changed = true
                  } else if (msgCount === 1) {
                    const recent = await listRecentMessages(next.id, 2)
                    if (!recent.some((m) => m.role === 'user')) {
                      next = { ...next, isDraft: true }
                      changed = true
                    }
                  }
                }
                if (changed) await putConversation(next)
                return next
              }),
            )
          }

          set({
            contacts: [ASSISTANT_CONTACT, ...allCustomContacts],
            conversations: sortConversations(conversations),
            hydrated: true,
          })
        } catch (error) {
          console.error('[miniphone-ai] IndexedDB 不可用，本次聊天不会被保存', error)
          const now = Date.now()
          const demoContact = buildDemoContact(now)
          const fallbackAssistant = buildAssistantConversation(now - 1000, {
            id: ASSISTANT_ID,
            isDraft: true,
          })
          set({
            contacts: [ASSISTANT_CONTACT, demoContact],
            conversations: [buildDemoConversation(now), fallbackAssistant],
            messagesByConversation: {
              [fallbackAssistant.id]: [
                buildAssistantWelcomeMessage(now - 1000, fallbackAssistant.id),
              ],
              [DEMO_CHARACTER_ID]: buildDemoInitialMessages(now),
            },
            hasMoreByConversation: {},
            hydrated: true,
            persistent: false,
          })
        }
      })()
      return hydratePromise
    },

    openConversation: async (conversationId) => {
      set({ activeConversationId: conversationId })

      patchConversation(conversationId, (c) =>
        c.unread === 0 ? c : { ...c, unread: 0 },
      )

      if (get().messagesByConversation[conversationId]) return

      try {
        const page = await listMessages(conversationId, { limit: PAGE_SIZE })
        set((state) => {
          const existing = state.messagesByConversation[conversationId] ?? []
          const knownIds = new Set(existing.map((m) => m.id))
          const merged = [
            ...page.messages.filter((m) => !knownIds.has(m.id)),
            ...existing,
          ].sort((a, b) => a.createdAt - b.createdAt)
          return {
            messagesByConversation: {
              ...state.messagesByConversation,
              [conversationId]: merged,
            },
            hasMoreByConversation: {
              ...state.hasMoreByConversation,
              [conversationId]: page.hasMore,
            },
          }
        })
      } catch (error) {
        console.error('[miniphone-ai] 读取历史消息失败', error)
        set((state) => ({
          messagesByConversation: {
            ...state.messagesByConversation,
            [conversationId]: state.messagesByConversation[conversationId] ?? [],
          },
        }))
      }
    },

    closeConversation: (conversationId) => {
      if (get().activeConversationId === conversationId) {
        set({ activeConversationId: null })
      }
    },

    loadOlderMessages: async (conversationId) => {
      if (olderLoading.has(conversationId)) return 0
      if (!get().hasMoreByConversation[conversationId]) return 0
      const first = get().messagesByConversation[conversationId]?.[0]
      if (!first) return 0

      olderLoading.add(conversationId)
      try {
        const page = await listMessages(conversationId, {
          limit: PAGE_SIZE,
          beforeCreatedAt: first.createdAt,
        })
        set((state) => {
          const existing = state.messagesByConversation[conversationId] ?? []
          const knownIds = new Set(existing.map((m) => m.id))
          return {
            messagesByConversation: {
              ...state.messagesByConversation,
              [conversationId]: [
                ...page.messages.filter((m) => !knownIds.has(m.id)),
                ...existing,
              ],
            },
            hasMoreByConversation: {
              ...state.hasMoreByConversation,
              [conversationId]: page.hasMore,
            },
          }
        })
        return page.messages.length
      } catch (error) {
        console.error('[miniphone-ai] 加载更早消息失败', error)
        return 0
      } finally {
        olderLoading.delete(conversationId)
      }
    },

    sendMessage: async (conversationId, payload) => {
      const conversation = getConversation(conversationId)
      if (!conversation) return
      if (get().generatingByConversation[conversationId]) return

      const contact = getContactById(conversation.contactId)
      const isAssistant = Boolean(contact?.isAssistant)

      const text = (payload.content ?? '').trim()
      const imageId = payload.imageId
      if (!text && !imageId) return

      // 普通角色支持「切换剧情模式」等口令；小助手始终保持助手模式
      if (!imageId && !isAssistant) {
        const commandMode = parseModeCommand(text)
        if (commandMode) {
          await get().switchMode(conversationId, commandMode, 'command')
          return
        }
      }

      const userMessage: ChatMessage = {
        id: createId(),
        conversationId,
        role: 'user',
        kind: imageId ? 'image' : 'text',
        content: text,
        imageId,
        channel: isAssistant ? 'im' : conversation.mode,
        createdAt: nextTimestamp(conversationId),
        status: 'done',
      }

      appendMessages(conversationId, [userMessage])
      patchConversation(conversationId, (c) => ({
        ...c,
        isDraft: undefined,
        lastMessage: previewText(userMessage),
        updatedAt: userMessage.createdAt,
        unread: 0,
      }))

      try {
        await putMessage(userMessage)
      } catch (error) {
        console.error('[miniphone-ai] 保存消息失败', error)
      }

      await generateReply(conversationId)
    },

    continueStory: async (conversationId) => {
      const conversation = getConversation(conversationId)
      if (!conversation) return
      const contact = getContactById(conversation.contactId)
      if (contact?.isAssistant) return
      if (get().generatingByConversation[conversationId]) return
      await generateReply(conversationId, buildContinueTurn(conversation.mode))
    },

    retryMessage: async (conversationId, messageId) => {
      if (get().generatingByConversation[conversationId]) return
      const target = get().messagesByConversation[conversationId]?.find(
        (m) => m.id === messageId,
      )
      if (!target || target.status !== 'error') return

      removeMessage(conversationId, messageId)
      try {
        await deleteMessage(messageId)
      } catch (error) {
        console.error('[miniphone-ai] 删除失败消息出错', error)
      }
      await generateReply(conversationId, target.transientTurn)
    },

    regenerateMessage: async (conversationId, messageId) => {
      if (get().generatingByConversation[conversationId]) return
      const list = get().messagesByConversation[conversationId] ?? []
      const target = list.find((m) => m.id === messageId)
      if (!target || target.role !== 'assistant' || target.status === 'streaming') return

      const kept = list.filter((m) => m.createdAt < target.createdAt)
      set((state) => ({
        messagesByConversation: {
          ...state.messagesByConversation,
          [conversationId]: kept,
        },
      }))
      try {
        await deleteMessagesFrom(conversationId, target.createdAt, true)
      } catch (error) {
        console.error('[miniphone-ai] 重生成前清理消息失败', error)
      }
      syncConversationSummary(conversationId)
      await generateReply(conversationId, target.transientTurn)
    },

    editMessage: async (conversationId, messageId, content, options) => {
      if (get().generatingByConversation[conversationId]) return
      const trimmed = content.trim()
      if (!trimmed) return
      const list = get().messagesByConversation[conversationId] ?? []
      const target = list.find((m) => m.id === messageId)
      if (!target || target.status === 'streaming' || target.kind === 'modeSwitch') return

      const updated: ChatMessage = { ...target, content: trimmed }
      if (options?.regenerate) {
        const kept = list
          .filter((m) => m.createdAt <= target.createdAt)
          .map((m) => (m.id === messageId ? updated : m))
        set((state) => ({
          messagesByConversation: {
            ...state.messagesByConversation,
            [conversationId]: kept,
          },
        }))
        try {
          await putMessage(updated)
          await deleteMessagesFrom(conversationId, target.createdAt, false)
        } catch (error) {
          console.error('[miniphone-ai] 编辑并回溯消息失败', error)
        }
        syncConversationSummary(conversationId)
        await generateReply(conversationId)
        return
      }

      patchMessage(conversationId, messageId, { content: trimmed })
      try {
        await putMessage(updated)
      } catch (error) {
        console.error('[miniphone-ai] 保存编辑后的消息失败', error)
      }
      syncConversationSummary(conversationId)
    },

    deleteSingleMessage: async (conversationId, messageId) => {
      if (get().generatingByConversation[conversationId]) return
      const target = get().messagesByConversation[conversationId]?.find(
        (m) => m.id === messageId,
      )
      if (!target || target.status === 'streaming') return

      removeMessage(conversationId, messageId)
      try {
        await deleteMessage(messageId)
      } catch (error) {
        console.error('[miniphone-ai] 删除单条消息失败', error)
      }
      syncConversationSummary(conversationId)
    },

    rewindToMessage: async (conversationId, messageId, includeTarget = false) => {
      if (get().generatingByConversation[conversationId]) return
      const list = get().messagesByConversation[conversationId] ?? []
      const target = list.find((m) => m.id === messageId)
      if (!target || target.status === 'streaming') return

      const kept = list.filter((m) =>
        includeTarget
          ? m.createdAt < target.createdAt
          : m.createdAt <= target.createdAt,
      )
      set((state) => ({
        messagesByConversation: {
          ...state.messagesByConversation,
          [conversationId]: kept,
        },
      }))
      try {
        await deleteMessagesFrom(conversationId, target.createdAt, includeTarget)
      } catch (error) {
        console.error('[miniphone-ai] 回溯消息失败', error)
      }
      syncConversationSummary(conversationId)
    },

    stopGeneration: (conversationId) => {
      controllers.get(conversationId)?.abort()
    },

    switchMode: async (conversationId, mode, by = 'button') => {
      const conversation = getConversation(conversationId)
      if (!conversation || conversation.mode === mode) return
      const contact = getContactById(conversation.contactId)
      if (contact?.isAssistant) return
      if (get().generatingByConversation[conversationId]) return

      const divider: ChatMessage = {
        id: createId(),
        conversationId,
        role: 'system',
        kind: 'modeSwitch',
        content: modeSwitchText(mode),
        channel: mode,
        createdAt: nextTimestamp(conversationId),
        status: 'done',
        modeSwitchBy: by,
      }

      appendMessages(conversationId, [divider])
      patchConversation(conversationId, (c) => ({ ...c, mode }))
      persist(putMessage(divider), '保存模式切换')
    },

    createCharacter: async (input) => persistNewCharacter(input),

    updateCharacter: async (contactId, input) => {
      const existing = getContactById(contactId)
      if (!existing || existing.isAssistant) return null

      const nextName =
        input.name !== undefined
          ? input.name.trim() || existing.name
          : existing.name
      const nextCharacterPrompt =
        input.characterPrompt !== undefined
          ? input.characterPrompt.trim()
          : existing.characterPrompt
      const nextImPrompt =
        input.imPrompt !== undefined ? input.imPrompt.trim() : existing.imPrompt
      const nextScenePrompt =
        input.scenePrompt !== undefined
          ? input.scenePrompt.trim()
          : existing.scenePrompt
      const nextGreeting =
        input.greeting !== undefined
          ? normalizeImGreeting(input.greeting) || `嗨，我是${nextName}`
          : existing.greeting
      const nextGreetingScene =
        input.greetingScene !== undefined
          ? input.greetingScene.trim() || nextGreeting
          : existing.greetingScene
      const nextSubtitle =
        input.subtitle !== undefined
          ? input.subtitle.trim() || '自定义角色'
          : existing.subtitle
      const nextBio =
        input.bio !== undefined
          ? input.bio.trim() ||
            (nextCharacterPrompt ?? '').replace(/\s+/g, ' ').slice(0, 48) ||
            existing.bio
          : existing.bio
      const nextAvatarImageId =
        input.avatarImageId === null
          ? undefined
          : input.avatarImageId !== undefined
            ? input.avatarImageId
            : existing.avatarImageId
      const nextChatWallpaperImageId =
        input.chatWallpaperImageId === null
          ? undefined
          : input.chatWallpaperImageId !== undefined
            ? input.chatWallpaperImageId
            : existing.chatWallpaperImageId
      const nextUserPersonaOverride =
        input.userPersonaOverride !== undefined
          ? input.userPersonaOverride.trim() || undefined
          : existing.userPersonaOverride

      const updated: Contact = {
        ...existing,
        name: nextName,
        subtitle: nextSubtitle,
        bio: nextBio,
        palette: input.palette ?? existing.palette,
        avatarImageId: nextAvatarImageId,
        chatWallpaperImageId: nextChatWallpaperImageId,
        characterPrompt: nextCharacterPrompt,
        imPrompt: nextImPrompt,
        scenePrompt: nextScenePrompt,
        greeting: nextGreeting,
        greetingScene: nextGreetingScene,
        userPersonaOverride: nextUserPersonaOverride,
        enableUnsentDraft:
          input.enableUnsentDraft !== undefined
            ? input.enableUnsentDraft
            : existing.enableUnsentDraft,
        enableBehindScene:
          input.enableBehindScene !== undefined
            ? input.enableBehindScene
            : existing.enableBehindScene,
        worldBook:
          input.worldBook !== undefined ? input.worldBook : existing.worldBook,
        alternateGreetings:
          input.alternateGreetings !== undefined
            ? input.alternateGreetings
            : existing.alternateGreetings,
      }

      set((state) => ({
        contacts: state.contacts.map((c) => (c.id === contactId ? updated : c)),
      }))
      await putContact(updated).catch((error) =>
        console.error('[miniphone-ai] 更新角色设定失败', error),
      )
      return updated
    },

    clearConversation: async (conversationId, options) => {
      controllers.get(conversationId)?.abort()
      const conversation = getConversation(conversationId)
      const contact = conversation
        ? getContactById(conversation.contactId)
        : undefined
      if (!conversation || !contact) return

      const keepOpening = options?.keepOpening !== false
      const now = Date.now()
      let nextMessages: ChatMessage[] = []
      if (keepOpening) {
        nextMessages = contact.isAssistant
          ? [buildAssistantWelcomeMessage(now, conversationId)]
          : [
              {
                id: createId(),
                conversationId,
                role: 'assistant',
                kind: 'text',
                content: openingTextForContact(contact, conversation.mode),
                channel: conversation.mode,
                createdAt: now,
                status: 'done',
              },
            ]
      }

      set((state) => ({
        messagesByConversation: {
          ...state.messagesByConversation,
          [conversationId]: nextMessages,
        },
        hasMoreByConversation: {
          ...state.hasMoreByConversation,
          [conversationId]: false,
        },
      }))

      try {
        await deleteConversationMessages(conversationId)
        if (nextMessages.length > 0) {
          await putMessage(nextMessages[0])
        }
      } catch (error) {
        console.error('[miniphone-ai] 清空聊天记录失败', error)
      }

      patchConversation(conversationId, (c) => ({
        ...c,
        ...(contact.isAssistant ? { isDraft: true } : {}),
        lastMessage: nextMessages[0] ? conversationPreview(nextMessages[0]) : '',
        updatedAt: now,
        unread: 0,
      }))
    },

    deleteCharacter: async (contactId) => {
      const existing = getContactById(contactId)
      if (!existing || existing.isAssistant) return false

      const relatedConvs = get().conversations.filter(
        (c) => c.contactId === contactId,
      )
      for (const conv of relatedConvs) {
        controllers.get(conv.id)?.abort()
      }

      const removedConvIds = new Set(relatedConvs.map((c) => c.id))
      set((state) => {
        const nextMessages = { ...state.messagesByConversation }
        const nextHasMore = { ...state.hasMoreByConversation }
        for (const id of removedConvIds) {
          delete nextMessages[id]
          delete nextHasMore[id]
        }
        return {
          contacts: state.contacts.filter((c) => c.id !== contactId),
          conversations: state.conversations.filter(
            (c) => !removedConvIds.has(c.id),
          ),
          messagesByConversation: nextMessages,
          hasMoreByConversation: nextHasMore,
          activeConversationId:
            state.activeConversationId &&
            removedConvIds.has(state.activeConversationId)
              ? null
              : state.activeConversationId,
        }
      })

      await Promise.all([
        deleteContact(contactId),
        ...relatedConvs.flatMap((c) => [
          deleteConversation(c.id),
          deleteConversationMessages(c.id),
        ]),
      ]).catch((error) => console.error('[miniphone-ai] 删除角色失败', error))

      return true
    },

    refreshMoment: async (contactId, options) => {
      const contact = getContactById(contactId)
      if (!contact || contact.isAssistant) {
        return { ok: false, error: '找不到该角色' }
      }

      if (!options?.force && isMomentFresh(contact.latestMoment)) {
        return { ok: true, moment: contact.latestMoment!, cached: true }
      }

      const { apiConfig, userProfile } = useSettingsStore.getState()
      if (!apiConfig) {
        // 免 API 示范角色：支持零延迟切换 3 套精选此刻切片体验
        if (contact.isDemo || contact.id === DEMO_CHARACTER_ID) {
          const nextIndex = options?.force
            ? nextDemoMomentIndex(contact.latestMoment)
            : 0
          const demoMoment = buildDemoMoment(Date.now(), nextIndex)
          const updated: Contact = { ...contact, latestMoment: demoMoment }
          set((state) => ({
            contacts: state.contacts.map((c) =>
              c.id === contactId ? updated : c,
            ),
          }))
          persist(putContact(updated), '保存体验此刻切片')
          return { ok: true, moment: demoMoment, cached: !options?.force }
        }
        return {
          ok: false,
          notConfigured: true,
          error:
            '还没有配置 API，先去「设置 → 模型与 API」一键选服务商粘贴 Key 即可解锁。',
        }
      }

      const conv = get().conversations.find((c) => c.contactId === contactId)
      const recentHistory = conv
        ? await listRecentMessages(conv.id, 12).catch(
            () => get().messagesByConversation[conv.id]?.slice(-12) ?? [],
          )
        : []

      const res = await generateCharacterMoment({
        contact,
        config: apiConfig,
        userProfile,
        recentHistory,
        signal: options?.signal,
      })

      if (!res.ok) {
        return { ok: false, error: res.error }
      }

      const latestContact = getContactById(contactId)
      if (latestContact) {
        const updated: Contact = { ...latestContact, latestMoment: res.moment }
        set((state) => ({
          contacts: state.contacts.map((c) => (c.id === contactId ? updated : c)),
        }))
        persist(putContact(updated), '保存角色此刻切片')
      }

      return { ok: true, moment: res.moment, cached: false }
    },

    enterChatFromMoment: async (contactId, mode) => {
      const contact = getContactById(contactId)
      const conv = get().conversations.find((c) => c.contactId === contactId)
      if (!contact || !conv) return null
      const moment = contact.latestMoment

      await get().openConversation(conv.id)

      if (conv.mode !== mode) {
        await get().switchMode(conv.id, mode, 'button')
      }

      if (!moment) return conv.id

      if (mode === 'scene') {
        // 推门去找 TA：把当前切片直接落成线下剧情的场景旁白（防同一条切片重复写入）
        const list = get().messagesByConversation[conv.id] ?? []
        const latest = list[list.length - 1]
        const alreadyInserted =
          latest &&
          latest.role === 'assistant' &&
          latest.channel === 'scene' &&
          latest.content.trim() === moment.scene.trim()

        if (!alreadyInserted) {
          const sceneMessage: ChatMessage = {
            id: createId(),
            conversationId: conv.id,
            role: 'assistant',
            kind: 'text',
            content: moment.scene,
            channel: 'scene',
            createdAt: nextTimestamp(conv.id),
            status: 'done',
          }
          appendMessages(conv.id, [sceneMessage])
          persist(putMessage(sceneMessage), '保存推门剧情切片')
          patchConversation(conv.id, (c) => ({
            ...c,
            mode: 'scene',
            lastMessage: conversationPreview(sceneMessage),
            updatedAt: sceneMessage.createdAt,
            pendingMoment: moment,
          }))
        } else {
          patchConversation(conv.id, (c) => ({ ...c, pendingMoment: moment }))
        }
      } else {
        // 发消息聊聊：静默挂入 pendingMoment，下一轮私聊自然承接
        patchConversation(conv.id, (c) => ({
          ...c,
          mode: 'im',
          pendingMoment: moment,
        }))
      }

      return conv.id
    },

    createCharacterFromDraft: async (messageId) => {
      if (creatingDrafts.has(messageId)) return null
      const msg = findLoadedMessageById(messageId)
      const draft = msg?.characterDraft
      if (!msg || !draft) return null

      if (draft.status === 'created' && draft.contactId) {
        return getContactById(draft.contactId) ?? null
      }

      creatingDrafts.add(messageId)
      try {
        const contact = await persistNewCharacter({
          name: draft.name,
          subtitle: draft.subtitle,
          bio: draft.bio,
          palette: draft.palette,
          characterPrompt: draft.characterPrompt,
          imPrompt: draft.imPrompt,
          scenePrompt: draft.scenePrompt,
          greeting: draft.greeting,
          greetingScene: draft.greetingScene,
          worldBook: draft.worldBook,
          alternateGreetings: draft.alternateGreetings,
          initialMode: 'im',
        })
        await markDraftCreated(msg.conversationId, messageId, contact)
        return contact
      } finally {
        creatingDrafts.delete(messageId)
      }
    },

    openCharacterFromDraft: async (messageId, mode) => {
      const msg = findLoadedMessageById(messageId)
      const draft = msg?.characterDraft
      if (!msg || !draft) return null

      let contact: Contact | null = null
      const alreadyCreated = Boolean(draft.status === 'created' && draft.contactId)

      if (alreadyCreated && draft.contactId) {
        contact = getContactById(draft.contactId) ?? null
      }

      if (!contact) {
        if (creatingDrafts.has(messageId)) return null
        creatingDrafts.add(messageId)
        try {
          contact = await persistNewCharacter({
            name: draft.name,
            subtitle: draft.subtitle,
            bio: draft.bio,
            palette: draft.palette,
            characterPrompt: draft.characterPrompt,
            imPrompt: draft.imPrompt,
            scenePrompt: draft.scenePrompt,
            greeting: draft.greeting,
            greetingScene: draft.greetingScene,
            worldBook: draft.worldBook,
            alternateGreetings: draft.alternateGreetings,
            initialMode: mode,
          })
          await markDraftCreated(msg.conversationId, messageId, contact)
          return contact.id
        } finally {
          creatingDrafts.delete(messageId)
        }
      }

      // 已创建的角色：优先进入该角色最近活跃的存档会话，切换目标模式，若目标模式下尚无消息则补入开场白
      const conv =
        getLatestConversationForContact(contact.id) ?? getConversation(contact.id)
      const targetConvId = conv?.id ?? contact.id
      if (conv && conv.mode !== mode) {
        patchConversation(targetConvId, (c) => ({ ...c, mode }))
      }
      const existing = await listRecentMessages(targetConvId, 20).catch(
        () => get().messagesByConversation[targetConvId] ?? [],
      )
      const hasChannelMsg = existing.some(
        (m) => m.role === 'assistant' && m.channel === mode,
      )
      if (!hasChannelMsg) {
        const opening: ChatMessage = {
          id: createId(),
          conversationId: targetConvId,
          role: 'assistant',
          kind: 'text',
          content: openingTextForContact(contact, mode),
          channel: mode,
          createdAt: nextTimestamp(targetConvId),
          status: 'done',
        }
        if (get().messagesByConversation[targetConvId]) {
          appendMessages(targetConvId, [opening])
        }
        patchConversation(targetConvId, (c) => ({
          ...c,
          lastMessage: conversationPreview(opening),
          updatedAt: opening.createdAt,
        }))
        persist(putMessage(opening), '保存开场白')
      }

      return targetConvId
    },

    startNewAssistantSession: async () => {
      const now = Date.now()
      const existingDraft = get().conversations.find(
        (c) => c.contactId === ASSISTANT_ID && c.isDraft,
      )

      if (existingDraft) {
        const refreshed: Conversation = {
          ...existingDraft,
          title: formatAssistantSessionTitle(now),
          createdAt: now,
          updatedAt: now,
          lastMessage: ASSISTANT_WELCOME_PREVIEW,
          unread: 0,
          isDraft: true,
        }
        const existingMsgs = get().messagesByConversation[existingDraft.id]
        const reuseInPlace = Boolean(
          existingMsgs &&
            existingMsgs.length === 1 &&
            existingMsgs[0].role === 'assistant',
        )
        const nextWelcome = reuseInPlace
          ? { ...existingMsgs[0], createdAt: now }
          : buildAssistantWelcomeMessage(now, existingDraft.id)

        set((state) => ({
          conversations: sortConversations(
            state.conversations.map((c) =>
              c.id === existingDraft.id ? refreshed : c,
            ),
          ),
          messagesByConversation: {
            ...state.messagesByConversation,
            [existingDraft.id]: [nextWelcome],
          },
          hasMoreByConversation: {
            ...state.hasMoreByConversation,
            [existingDraft.id]: false,
          },
        }))

        try {
          if (!reuseInPlace) {
            await deleteConversationMessages(existingDraft.id)
          }
          await Promise.all([
            putConversation(refreshed),
            putMessage(nextWelcome),
          ])
        } catch (error) {
          console.error('[miniphone-ai] 刷新小助手会话失败', error)
        }

        return existingDraft.id
      }

      const freshConv = buildAssistantConversation(now, { isDraft: true })
      const welcome = buildAssistantWelcomeMessage(now, freshConv.id)

      set((state) => ({
        conversations: sortConversations([freshConv, ...state.conversations]),
        messagesByConversation: {
          ...state.messagesByConversation,
          [freshConv.id]: [welcome],
        },
        hasMoreByConversation: {
          ...state.hasMoreByConversation,
          [freshConv.id]: false,
        },
      }))

      await Promise.all([
        putConversation(freshConv),
        putMessage(welcome),
      ]).catch((error) => console.error('[miniphone-ai] 创建小助手新会话失败', error))

      return freshConv.id
    },

    deleteAssistantSession: async (conversationId) => {
      const target = getConversation(conversationId)
      if (!target || target.contactId !== ASSISTANT_ID) return null

      controllers.get(conversationId)?.abort()
      controllers.delete(conversationId)
      const wasActive = get().activeConversationId === conversationId

      set((state) => {
        const nextMsgs = { ...state.messagesByConversation }
        delete nextMsgs[conversationId]
        const nextMore = { ...state.hasMoreByConversation }
        delete nextMore[conversationId]
        const nextGen = { ...state.generatingByConversation }
        delete nextGen[conversationId]
        return {
          conversations: state.conversations.filter((c) => c.id !== conversationId),
          messagesByConversation: nextMsgs,
          hasMoreByConversation: nextMore,
          generatingByConversation: nextGen,
          activeConversationId: wasActive ? null : state.activeConversationId,
        }
      })

      await Promise.all([
        deleteConversation(conversationId),
        deleteConversationMessages(conversationId),
      ]).catch((error) => console.error('[miniphone-ai] 删除小助手会话失败', error))

      const remainingAssistant = get().conversations.filter(
        (c) => c.contactId === ASSISTANT_ID,
      )
      if (wasActive || remainingAssistant.length === 0) {
        return await get().startNewAssistantSession()
      }
      return null
    },

    importCharacterFromCard: async (file) => {
      const card = await parseTavernCardFile(file)
      let avatarImageId: string | undefined
      if (card.avatarBlob) {
        try {
          const saved = await saveImageBlob(card.avatarBlob, { name: file.name })
          avatarImageId = saved.id
        } catch (error) {
          console.error('[miniphone-ai] 保存导入角色卡头像失败', error)
        }
      }
      const contact = await persistNewCharacter({
        name: card.name,
        subtitle: card.subtitle,
        bio: card.bio,
        palette: card.palette,
        avatarImageId,
        characterPrompt: card.characterPrompt,
        imPrompt: card.imPrompt,
        scenePrompt: card.scenePrompt,
        greeting: card.greeting,
        greetingScene: card.greetingScene,
        initialMode: card.initialMode,
        worldBook: card.worldBook,
        alternateGreetings: card.alternateGreetings,
      })
      return { contact, conversationId: contact.id }
    },

    createCharacterBranch: async (contactId, input) => {
      const contact = getContactById(contactId)
      if (!contact || contact.isAssistant) return null

      const now = Date.now()
      const branchId = `${contactId}-b-${createId().slice(0, 6)}`
      const mode: ChatMode = input?.mode ?? 'im'
      const rawOpening = (input?.openingContent ?? '').trim()
      const openingContent = rawOpening
        ? mode === 'im'
          ? normalizeImGreeting(rawOpening)
          : rawOpening
        : openingTextForContact(contact, mode)

      const existingCount = get().conversations.filter(
        (c) => c.contactId === contactId,
      ).length
      const title =
        (input?.title ?? '').trim().slice(0, 28) ||
        `平行线 ${existingCount + 1}`

      const openingMessage: ChatMessage = {
        id: createId(),
        conversationId: branchId,
        role: 'assistant',
        kind: 'text',
        content: openingContent,
        channel: mode,
        createdAt: now,
        status: 'done',
      }

      const branchConv: Conversation = {
        id: branchId,
        contactId,
        title,
        createdAt: now,
        userPersonaOverride: (input?.userPersonaOverride ?? '').trim() || undefined,
        lastMessage: conversationPreview(openingMessage),
        updatedAt: now,
        unread: 0,
        mode,
      }

      set((state) => ({
        conversations: sortConversations([branchConv, ...state.conversations]),
        messagesByConversation: {
          ...state.messagesByConversation,
          [branchId]: [openingMessage],
        },
        hasMoreByConversation: {
          ...state.hasMoreByConversation,
          [branchId]: false,
        },
      }))

      await Promise.all([
        putConversation(branchConv),
        putMessage(openingMessage),
      ]).catch((error) => console.error('[miniphone-ai] 创建平行存档失败', error))

      return branchId
    },

    updateCharacterBranch: async (conversationId, patch) => {
      const conv = getConversation(conversationId)
      if (!conv) return
      patchConversation(conversationId, (c) => ({
        ...c,
        ...(patch.title !== undefined
          ? { title: patch.title.trim().slice(0, 28) || '主线' }
          : {}),
        ...(patch.userPersonaOverride !== undefined
          ? { userPersonaOverride: patch.userPersonaOverride.trim() || undefined }
          : {}),
      }))
    },

    deleteCharacterBranch: async (conversationId) => {
      const target = getConversation(conversationId)
      if (!target || target.contactId === ASSISTANT_ID) return null
      const contactId = target.contactId
      const contact = getContactById(contactId)

      controllers.get(conversationId)?.abort()
      controllers.delete(conversationId)
      const wasActive = get().activeConversationId === conversationId

      set((state) => {
        const nextMsgs = { ...state.messagesByConversation }
        delete nextMsgs[conversationId]
        const nextMore = { ...state.hasMoreByConversation }
        delete nextMore[conversationId]
        const nextGen = { ...state.generatingByConversation }
        delete nextGen[conversationId]
        return {
          conversations: state.conversations.filter((c) => c.id !== conversationId),
          messagesByConversation: nextMsgs,
          hasMoreByConversation: nextMore,
          generatingByConversation: nextGen,
          activeConversationId: wasActive ? null : state.activeConversationId,
        }
      })

      await Promise.all([
        deleteConversation(conversationId),
        deleteConversationMessages(conversationId),
      ]).catch((error) => console.error('[miniphone-ai] 删除平行存档失败', error))

      const siblings = get()
        .conversations.filter((c) => c.contactId === contactId)
        .sort((a, b) => b.updatedAt - a.updatedAt)

      if (siblings.length === 0 && contact) {
        return await get().createCharacterBranch(contactId, {
          title: '主线',
          mode: 'im',
        })
      }
      if (wasActive) {
        return siblings[0]?.id ?? null
      }
      return null
    },
  }
})
