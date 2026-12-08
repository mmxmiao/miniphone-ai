export type MessageRole = 'user' | 'assistant' | 'system'
export type MessageStatus = 'sending' | 'streaming' | 'done' | 'error'

/**
 * 消息体类型
 * - text：普通文本
 * - image：图片（imageId 指向 IndexedDB images 表，content 为可选说明）
 * - modeSwitch：线上/剧情模式切换分隔条（role 固定为 system，不参与 AI 上下文）
 * - characterDraft：小助手生成的角色草稿卡片（附带确认/修改/开聊按钮）
 */
export type MessageKind = 'text' | 'image' | 'modeSwitch' | 'characterDraft'

/**
 * 会话模式
 * - im：线上即时通讯（短句、口语、多气泡）
 * - scene：线下剧情（旁白 + 对白，长段落）
 */
export type ChatMode = 'im' | 'scene'

export type ModeSwitchBy = 'button' | 'command'

/** 接口失败原因，用于消息气泡展示与重试逻辑 */
export type MessageErrorCode =
  | 'not_configured'
  | 'network'
  | 'http'
  | 'timeout'
  | 'empty'
  | 'unknown'

export type AvatarPalette =
  | 'peach'
  | 'sage'
  | 'sand'
  | 'mist'
  | 'lavender'

export interface Contact {
  id: string
  name: string
  age?: number
  subtitle: string
  bio: string
  palette: AvatarPalette
  avatarUrl?: string
  online?: boolean
  avatarImageId?: string
  /** 是否为内置「我的小助手」 */
  isAssistant?: boolean
  /** 共用人设（线上、线下都会注入） */
  characterPrompt?: string
  /** 仅线上模式追加的人设 */
  imPrompt?: string
  /** 仅线下剧情模式追加的人设 */
  scenePrompt?: string
  /** 线上模式首次开场白（多气泡用 \n\n 分隔） */
  greeting?: string
  /** 线下剧情首次开场白 */
  greetingScene?: string
  createdAt?: number
}

export interface CharacterDraft {
  name: string
  subtitle: string
  bio: string
  palette: AvatarPalette
  characterPrompt: string
  imPrompt: string
  scenePrompt: string
  greeting: string
  greetingScene: string
  status: 'draft' | 'created'
  /** 创建后关联的角色/会话 id */
  contactId?: string
}

export interface Conversation {
  id: string
  contactId: string
  lastMessage: string
  updatedAt: number
  unread: number
  /** 当前会话模式，持久化 */
  mode: ChatMode
}

export interface ChatMessage {
  id: string
  conversationId: string
  role: MessageRole
  kind: MessageKind
  content: string
  imageId?: string
  /** 消息产生时所处的模式，用于历史回显时决定展示样式 */
  channel: ChatMode
  createdAt: number
  status: MessageStatus
  /** kind=modeSwitch 时的触发方式 */
  modeSwitchBy?: ModeSwitchBy
  /** kind=characterDraft 时的角色草稿内容 */
  characterDraft?: CharacterDraft
  /** status=error 时的展示文案 */
  errorMessage?: string
  errorCode?: MessageErrorCode
  /** 「快进剧情」产生的临时用户指令，仅用于错误后重试，不进入历史 */
  transientTurn?: string
}
