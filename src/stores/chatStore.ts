import { create } from 'zustand'

import {
  ASSISTANT_CONTACT,
  ASSISTANT_ID,
  buildAssistantConversation,
  buildAssistantWelcomeMessage,
  LEGACY_MOCK_CONVERSATION_IDS,
} from '@/data/seed'
import { requestChatCompletion } from '@/lib/api/openai'
import type { ApiErrorCode } from '@/lib/api/types'
import {
  ASSISTANT_TOOLS,
  matchCreateIntent,
  normalizeCharacterDraft,
  normalizeImGreeting,
  openingTextForContact,
  paletteForName,
  parseAssistantReply,
  type AssistantTurnEffects,
} from '@/lib/assistant/character'
import { modeSwitchText, parseModeCommand } from '@/lib/chat/mode'
import { previewText, splitBubbles } from '@/lib/chat/text'
import { buildContextMessages } from '@/lib/context/build'
import { buildContinueTurn } from '@/lib/context/prompts'
import {
  countMessages,
  deleteConversation,
  deleteConversationMessages,
  deleteMessage,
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
} from '@/lib/db'
import { createId } from '@/lib/id'
import { blobToDataUrl } from '@/lib/image'
import { useSettingsStore } from '@/stores/settingsStore'
import type {
  AvatarPalette,
  CharacterDraft,
  ChatMessage,
  ChatMode,
  Contact,
  Conversation,
  MessageErrorCode,
  ModeSwitchBy,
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
  initialMode?: ChatMode
}

interface ChatState {
  contacts: Contact[]
  conversations: Conversation[]
  /** 已加载到内存的消息窗口（按时间升序），key 为会话 id */
  messagesByConversation: Record<string, ChatMessage[]>
  /** 更早之前是否还有未加载的历史 */
  hasMoreByConversation: Record<string, boolean>
  /** 正在等待 AI 回复的会话 */
  generatingByConversation: Record<string, boolean>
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
  stopGeneration: (conversationId: string) => void
  switchMode: (
    conversationId: string,
    mode: ChatMode,
    by?: ModeSwitchBy,
  ) => Promise<void>
  /** 手动新建角色，返回创建后的联系人 */
  createCharacter: (input: CreateCharacterInput) => Promise<Contact>
  /** 将小助手会话中的角色草稿卡片落库为正式角色 */
  createCharacterFromDraft: (messageId: string) => Promise<Contact | null>
  /** 确保草稿角色已创建，切换到目标模式并补入对应开场白，返回会话 ID */
  openCharacterFromDraft: (
    messageId: string,
    mode: ChatMode,
  ) => Promise<string | null>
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

  function getContactById(contactId: string): Contact | undefined {
    return get().contacts.find((c) => c.id === contactId)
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

  /** 将指定草稿消息标记为已创建并持久化 */
  async function markDraftCreated(
    messageId: string,
    contact: Contact,
  ): Promise<void> {
    const existing = get().messagesByConversation[ASSISTANT_ID]?.find(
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
    patchMessage(ASSISTANT_ID, messageId, { characterDraft: updatedDraft })
    await putMessage(updatedMessage).catch((error) =>
      console.error('[miniphone-ai] 更新草稿状态失败', error),
    )
  }

  /** 找出小助手会话里最近一条待确认草稿 */
  function findLatestPendingDraftMessage(): ChatMessage | undefined {
    const list = get().messagesByConversation[ASSISTANT_ID] ?? []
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

    const config = useSettingsStore.getState().apiConfig
    if (!config) {
      appendMessages(conversationId, [placeholder])
      failWithError(
        conversationId,
        placeholder,
        'not_configured',
        '还没有配置 API，请先到「设置 → 模型与 API」填写接口地址、Key 和模型。',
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
          patchMessage(conversationId, placeholder.id, { content: visibleText })
        },
        ...(isAssistant
          ? {
              tools: ASSISTANT_TOOLS,
              onToolCall: (name, argsRaw) => {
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
            kind: parsed.draft ? 'characterDraft' : 'text',
            content: parsed.text,
            characterDraft: parsed.draft ?? undefined,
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
              : findLatestPendingDraftMessage()
            if (targetMsg) {
              await get().createCharacterFromDraft(targetMsg.id)
            }
          }
          return
        }

        const done: ChatMessage = {
          ...placeholder,
          content: result.text,
          status: 'done',
          createdAt: Math.max(placeholder.createdAt, Date.now()),
        }
        patchMessage(conversationId, placeholder.id, done)
        persist(putMessage(done), '保存回复')
        touchConversationWithReply(conversationId, done)
        return
      }

      if (result.code === 'aborted') {
        const partial = result.partial ?? ''
        if (!partial) {
          removeMessage(conversationId, placeholder.id)
          return
        }
        const stopped: ChatMessage = { ...placeholder, content: partial, status: 'done' }
        patchMessage(conversationId, placeholder.id, stopped)
        persist(putMessage(stopped), '保存回复')
        touchConversationWithReply(conversationId, stopped)
        return
      }

      failWithError(
        conversationId,
        placeholder,
        toMessageErrorCode(result.code),
        result.error,
        result.partial ?? '',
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

          let conversations = existingConversations.filter(
            (c) =>
              c.id === ASSISTANT_ID ||
              customContacts.some((contact) => contact.id === c.contactId),
          )

          // 确保内置「我的小助手」会话存在，且首次启动带欢迎语
          const hasAssistantConv = conversations.some((c) => c.id === ASSISTANT_ID)
          const assistantMsgCount = await countMessages(ASSISTANT_ID)
          if (!hasAssistantConv || assistantMsgCount === 0) {
            const now = Date.now()
            const assistantConv = buildAssistantConversation(now)
            if (!hasAssistantConv) {
              await putConversation(assistantConv)
              conversations = [assistantConv, ...conversations]
            }
            if (assistantMsgCount === 0) {
              await putMessage(buildAssistantWelcomeMessage(now))
            }
          }

          set({
            contacts: [ASSISTANT_CONTACT, ...customContacts],
            conversations: sortConversations(conversations),
            hydrated: true,
          })
        } catch (error) {
          console.error('[miniphone-ai] IndexedDB 不可用，本次聊天不会被保存', error)
          const now = Date.now()
          set({
            contacts: [ASSISTANT_CONTACT],
            conversations: [buildAssistantConversation(now)],
            messagesByConversation: {
              [ASSISTANT_ID]: [buildAssistantWelcomeMessage(now)],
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

    createCharacterFromDraft: async (messageId) => {
      if (creatingDrafts.has(messageId)) return null
      const msg = get().messagesByConversation[ASSISTANT_ID]?.find(
        (m) => m.id === messageId,
      )
      const draft = msg?.characterDraft
      if (!draft) return null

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
          initialMode: 'im',
        })
        await markDraftCreated(messageId, contact)
        return contact
      } finally {
        creatingDrafts.delete(messageId)
      }
    },

    openCharacterFromDraft: async (messageId, mode) => {
      const msg = get().messagesByConversation[ASSISTANT_ID]?.find(
        (m) => m.id === messageId,
      )
      const draft = msg?.characterDraft
      if (!draft) return null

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
            initialMode: mode,
          })
          await markDraftCreated(messageId, contact)
          return contact.id
        } finally {
          creatingDrafts.delete(messageId)
        }
      }

      // 已创建的角色：切换目标模式，若目标模式下尚无消息则补入该模式开场白
      const conv = getConversation(contact.id)
      if (conv && conv.mode !== mode) {
        patchConversation(contact.id, (c) => ({ ...c, mode }))
      }
      const existing = await listRecentMessages(contact.id, 20).catch(
        () => get().messagesByConversation[contact.id] ?? [],
      )
      const hasChannelMsg = existing.some(
        (m) => m.role === 'assistant' && m.channel === mode,
      )
      if (!hasChannelMsg) {
        const opening: ChatMessage = {
          id: createId(),
          conversationId: contact.id,
          role: 'assistant',
          kind: 'text',
          content: openingTextForContact(contact, mode),
          channel: mode,
          createdAt: nextTimestamp(contact.id),
          status: 'done',
        }
        if (get().messagesByConversation[contact.id]) {
          appendMessages(contact.id, [opening])
        }
        patchConversation(contact.id, (c) => ({
          ...c,
          lastMessage: conversationPreview(opening),
          updatedAt: opening.createdAt,
        }))
        persist(putMessage(opening), '保存开场白')
      }

      return contact.id
    },
  }
})
