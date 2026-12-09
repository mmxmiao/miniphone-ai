export type MessageRole = 'user' | 'assistant' | 'system'
export type MessageStatus = 'sending' | 'streaming' | 'done' | 'error'

/**
 * 消息体类型
 * - text：普通文本
 * - image：图片（imageId 指向 IndexedDB images 表，content 为可选说明）
 * - modeSwitch：线上/剧情模式切换分隔条（role 固定为 system，不参与 AI 上下文）
 * - characterDraft：小助手生成的角色草稿卡片（附带确认/修改/开聊按钮）
 * - assistantAction：小助手完成调教人设或安排新剧情后的直达卡片
 */
export type MessageKind =
  | 'text'
  | 'image'
  | 'modeSwitch'
  | 'characterDraft'
  | 'assistantAction'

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

export interface CharacterMoment {
  id: string
  contactId: string
  /** 当前地点/时段简标，如「深夜 · 便利店玻璃窗边」 */
  location: string
  /** 2~3 句电影感微镜头描写 */
  scene: string
  /** TA 没说出口的一句私密心声（按住显影） */
  innerThought: string
  /** 生成时的时间戳 */
  generatedAt: number
}

/** 世界书（Lorebook / Character Book）单条设定，兼容酒馆 V2/V3 */
export interface WorldBookEntry {
  id: string
  /** 词条标题/备注 */
  title: string
  /** 触发关键词（任一命中近期对话即注入；constant=true 时常驻注入） */
  keywords: string[]
  /** 世界观/关系/背景正文 */
  content: string
  /** 是否常驻注入 */
  constant?: boolean
  /** 是否启用（默认 true） */
  enabled?: boolean
}

/** 多开局开场白（兼容酒馆 alternate_greetings 与原作名场面多开局） */
export interface AlternateGreeting {
  id: string
  /** 开局标题，如「雨夜重逢 IF 线」 */
  title: string
  /** 开局开场正文 */
  content: string
  /** 推荐默认模式 */
  mode: ChatMode
}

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
  /** 是否为内置免 API 体验示范角色（配置 API 后自动转为正常大模型对话） */
  isDemo?: boolean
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
  /** 仅对该角色生效的「我的身份/设定」，留空则使用全局用户人设 */
  userPersonaOverride?: string
  /** 线上模式是否允许角色偶尔触发「打了一半又删掉的心声」（默认开启） */
  enableUnsentDraft?: boolean
  /** 线上模式是否伴生「屏幕另一头的微剧情」（默认开启，平时隐藏，一键展开显影） */
  enableBehindScene?: boolean
  /** 角色专属世界书（关键词触发或常驻注入上下文） */
  worldBook?: WorldBookEntry[]
  /** 备选多开局列表（用于开启不同平行宇宙存档） */
  alternateGreetings?: AlternateGreeting[]
  /** 该角色专属的聊天背景壁纸（IndexedDB images 表 id，留空跟随全局外观） */
  chatWallpaperImageId?: string
  /** 缓存的「此刻在做什么」切片 */
  latestMoment?: CharacterMoment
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
  worldBook?: WorldBookEntry[]
  alternateGreetings?: AlternateGreeting[]
  /** 检索原作时命中的资料来源摘要，展示在草稿卡片上增加可信度 */
  canonSource?: string
  status: 'draft' | 'created'
  /** 创建后关联的角色/会话 id */
  contactId?: string
}

export interface AssistantActionCard {
  type: 'character_updated' | 'scene_launched' | 'branch_created'
  contactId: string
  /** 目标会话存档 ID（支持直接跳进新建的平行宇宙分支） */
  conversationId?: string
  contactName: string
  title: string
  summary: string
  location?: string
  preview?: string
  targetMode: ChatMode
}

export interface Conversation {
  id: string
  contactId: string
  /** 可选会话标题（用于小助手多会话或角色平行宇宙 IF 线标题） */
  title?: string
  /** 会话创建时间 */
  createdAt?: number
  /** 标记尚未发出首条用户消息的空白新会话，便于复用而不产生空记录堆积 */
  isDraft?: boolean
  /** 仅对当前平行线存档生效的「我的身份」（优先级高于角色级与全局用户人设） */
  userPersonaOverride?: string
  lastMessage: string
  updatedAt: number
  unread: number
  /** 当前会话模式，持久化 */
  mode: ChatMode
  /** 从「此刻切片」点击发消息时挂入的隐式状态，下一轮聊天自动衔接后清除 */
  pendingMoment?: CharacterMoment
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
  /** kind=assistantAction 时的小助手操作结果卡片 */
  assistantAction?: AssistantActionCard
  /** status=error 时的展示文案 */
  errorMessage?: string
  errorCode?: MessageErrorCode
  /** 「快进剧情」产生的临时用户指令，仅用于错误后重试，不进入历史 */
  transientTurn?: string
  /** 线上模式下角色打了一半又删掉的未发出心声 */
  unsentDraft?: string
  /** 线上模式下发这条消息时，屏幕另一头正在发生的微剧情现场 */
  behindScene?: string
}
