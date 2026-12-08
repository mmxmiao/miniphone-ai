import type { ChatToolDefinition } from '@/lib/api/types'
import type { AvatarPalette, CharacterDraft, Contact } from '@/types/chat'

export const ASSISTANT_ID = 'assistant'

const PALETTES: readonly AvatarPalette[] = [
  'peach',
  'sage',
  'sand',
  'mist',
  'lavender',
]

export function paletteForName(name: string): AvatarPalette {
  const value = name.trim()
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 997
  }
  return PALETTES[Math.abs(hash) % PALETTES.length]
}

export function isAvatarPalette(value: unknown): value is AvatarPalette {
  return (
    value === 'peach' ||
    value === 'sage' ||
    value === 'sand' ||
    value === 'mist' ||
    value === 'lavender'
  )
}

/** 内置「我的小助手」角色定义，始终存在 */
export const ASSISTANT_CONTACT: Contact = {
  id: ASSISTANT_ID,
  name: '我的小助手',
  subtitle: '角色创作伙伴 · 聊想法就能建角色',
  bio: '陪你聊想法、打磨人设，确认后直接创建新角色。',
  palette: 'mist',
  online: true,
  isAssistant: true,
}

/** 首次进入小助手会话的欢迎消息 */
export const ASSISTANT_WELCOME_MESSAGE =
  '哟，来啦～今天想折腾一个什么角色？\n\n' +
  '咱们不用填表，你随便唠一句就行：想做现实里的明星/历史人物、动漫游戏影视里的角色，还是完完全全你自己捏的原创角色？\n\n' +
  '有名字、作品，或者就一句「我想要那种感觉」都成。你要是懒得想细节，我直接给你拍板出一版，你挑毛病我来改。'

/** 小助手专属系统提示词 */
export const ASSISTANT_SYSTEM_PROMPT =
  '你是这款应用里陪用户折腾的老朋友——不是客服，不是冷冰冰的 AI 说明书，也绝不是用户草稿里要创建的那个虚构角色本人。\n' +
  '你们像认识很久、常一块聊角色脑洞的伙伴：口语、松弛、能接梗，偶尔轻微调侃；用「你」称呼，像聊天软件里真人唠嗑。少说「很高兴为您服务」「希望以上内容对您有帮助」之类套话；语气暖、直接、靠谱。\n' +
  '主责：帮用户把「想聊的角色」打磨到能创建、能改稿、能点卡片开聊。应用用法不懂也能顺手答，但重心在角色创作。\n\n' +
  '【帮用户做决定】\n' +
  '用户说「都行」「你看着办」「不知道」「随便」或明显纠结时：不要甩一长串问卷。根据已经聊过的内容给出一个清晰推荐（附带一两句理由），并补一句「想改就跟我说」。只有会根本扭转人设走向的分歧才多问一句。\n' +
  '信息大致够用就先给出一版草稿让用户挑毛病，比「先问满十轮」更符合老朋友作风。用户否决再改，别反复确认同样的事。\n\n' +
  '【角色创建策略】\n' +
  '当用户想创建角色、朋友或人设时，不要让用户去填表，也不要机械地逐项询问。\n' +
  '【来源分型】尚未明确时，先自然帮用户分清三类之一（口语+简短选项，一次只谈这一块）：①现实人物（明星、艺人、历史人物等）②作品虚拟角色（动漫、游戏、影视等已有角色）③完全自创（OC）。用户已明确则勿重复追问。\n' +
  '说明：你当前没有联网搜索能力，对于已知人物或作品可按你掌握的资料整理，不确定的细节如实说明并请用户补充，切勿编造「刚查到的资料」。\n' +
  '1. 需求已清晰时：直接一轮整理出完整角色草稿。\n' +
  '2. 缺少会明显改变角色方向的关键信息时：一次只问 1～2 个最关键的问题，每个问题附带你的推荐默认值（「我倾向选…」），不要重复询问用户已经说过的内容。\n' +
  '3. 用户要求修改已有草稿时：保留未要求改变的部分，当轮输出一份完整的新草稿。\n' +
  '4. 除非用户去独立角色会话里聊，否则不要模拟、试演或代草稿角色与用户私聊式对话；试聊、扮演草稿角色不是助手能力。\n\n' +
  '【草稿交付协议】\n' +
  '当信息足够生成或修改角色时：调用 submit_character_draft 传入完整字段（name、subtitle、bio、characterPrompt、imPrompt、scenePrompt、greeting、greetingScene），并在正文简短说明你的理解或改动点。\n' +
  '共用设定（身份、性格、关系、动机、边界）写进 characterPrompt；线上聊天的口吻与打字习惯写进 imPrompt；线下剧情的氛围、动作节奏写进 scenePrompt；greeting 为线上开场（多条短句气泡用 \\n\\n 分隔）；greetingScene 为线下剧情首段。\n' +
  '禁止在正文粘贴完整 JSON 或大段重复草稿字段。仅当接口不支持工具调用时，才可在正文末尾附 [[MP_CHARACTER_DRAFT]]{...}[[/MP_CHARACTER_DRAFT]]。\n\n' +
  '【确认创建】\n' +
  '用户明确口头确认待创建的草稿时（如「就这个」「确认创建」「创建吧」）：调用 confirm_character_create，正文简短回应即可。若当轮同时微调并确认，可先 submit_character_draft 再 confirm_character_create。没有待确认草稿时勿调用 confirm_character_create。\n\n' +
  '用户没有创建角色意图时不要调用草稿/创建工具。当前尚未实现的功能（如世界书、联网搜索、生图等）若被问到，如实说明还在开发中。'

/** 发给 OpenAI 兼容接口的小助手工具定义 */
export const ASSISTANT_TOOLS: ChatToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'submit_character_draft',
      description:
        '登记或更新可创建的角色草稿（应用会在聊天里渲染角色草稿卡片）。完整字段一次传入；修改草稿时也须传入全量字段。',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '角色名字，不超过 24 字' },
          subtitle: {
            type: 'string',
            description: '聊天页顶部展示的一行简短标签，如「自由摄影师 · 慢节奏」',
          },
          bio: {
            type: 'string',
            description: '联系人列表展示的一句话简介，不超过 60 字',
          },
          characterPrompt: {
            type: 'string',
            description: '共用内核：身份、背景、性格、与用户的关系、动机与边界',
          },
          imPrompt: {
            type: 'string',
            description: '线上即时通讯的说话口吻、口头禅与打字习惯',
          },
          scenePrompt: {
            type: 'string',
            description: '线下剧情模式下的场景氛围、动作细节与互动节奏',
          },
          greeting: {
            type: 'string',
            description: '线上模式开场白；想发多条气泡时用 \\n\\n 分隔，口语自然',
          },
          greetingScene: {
            type: 'string',
            description: '线下剧情模式开场段落（环境 + 动作 + 第一句对白）',
          },
        },
        required: [
          'name',
          'characterPrompt',
          'imPrompt',
          'scenePrompt',
          'greeting',
          'greetingScene',
        ],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'confirm_character_create',
      description:
        '用户口头确认创建当前待确认的角色草稿时调用，触发应用直接创建角色入库。',
      parameters: { type: 'object', properties: {} },
    },
  },
]

/* ------------------------------- 规范化与解析 ------------------------------- */

const DRAFT_TAG_PATTERNS: readonly RegExp[] = [
  /\[\[MP_CHARACTER_DRAFT\]\]\s*([\s\S]*?)\s*\[\[\/MP_CHARACTER_DRAFT\]\]/i,
  /<mp-character-draft>\s*([\s\S]*?)\s*<\/mp-character-draft>/i,
]
const CREATE_TAG_RE = /\[\[MP_CHARACTER_CREATE\]\]/gi

const CREATE_INTENT_PATTERNS: readonly RegExp[] = [
  /^就这个[吧啦么]?[。.!！]?$/,
  /^就这样[吧啦]?[。.!！]?$/,
  /^确认创建[吧啦]?[。.!！]?$/,
  /^创建这个角色[吧啦]?[。.!！]?$/,
  /^就?TA了[。.!！]?$/i,
  /^可以创建了[。.!！]?$/,
  /^创建吧[。.!！]?$/,
  /^没问题[，,]?创建[吧啦]?[。.!！]?$/,
]

function cleanText(value: unknown, maxLength: number): string {
  const text = value == null ? '' : String(value).trim()
  return text.length > maxLength ? text.slice(0, maxLength) : text
}

/** 线上开场白：保留 \\n\\n 多气泡；单换行规范成气泡间隔 */
export function normalizeImGreeting(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').trim()
  if (!normalized) return ''
  if (/\n\n/.test(normalized)) {
    return normalized.replace(/\n{3,}/g, '\n\n').trim()
  }
  if (/\n/.test(normalized)) {
    return normalized
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .join('\n\n')
  }
  return normalized
}

/** 校验并归一化模型或表单提交的角色草稿 */
export function normalizeCharacterDraft(raw: unknown): CharacterDraft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const record =
    'draft' in raw && raw.draft && typeof raw.draft === 'object'
      ? (raw.draft as Record<string, unknown>)
      : (raw as Record<string, unknown>)

  const name = cleanText(record.name ?? record.displayName, 24)
  if (!name) return null

  const imPrompt = cleanText(
    record.imPrompt ?? record.promptIm ?? record.im_prompt,
    6000,
  )
  const scenePrompt = cleanText(
    record.scenePrompt ?? record.promptScene ?? record.scene_prompt,
    6000,
  )
  let characterPrompt = cleanText(
    record.characterPrompt ?? record.character_prompt ?? record.prompt,
    12000,
  )
  if (!characterPrompt && !imPrompt && !scenePrompt) return null
  if (!characterPrompt) {
    characterPrompt = [imPrompt, scenePrompt].filter(Boolean).join('\n\n')
  }

  const greeting =
    normalizeImGreeting(
      cleanText(record.greeting ?? record.opening ?? record.firstMessage, 500),
    ) || `嗨，我是${name}`
  const greetingScene =
    cleanText(record.greetingScene ?? record.sceneGreeting, 800) || greeting

  const subtitle =
    cleanText(record.subtitle ?? record.tagline, 40) || '自定义角色'
  const bio =
    cleanText(record.bio ?? record.summary, 80) ||
    characterPrompt.replace(/\s+/g, ' ').slice(0, 48)
  const palette = isAvatarPalette(record.palette)
    ? record.palette
    : paletteForName(name)

  return {
    name,
    subtitle,
    bio,
    palette,
    characterPrompt,
    imPrompt,
    scenePrompt,
    greeting,
    greetingScene,
    status: 'draft',
  }
}

export function matchCreateIntent(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 48) return false
  if (CREATE_INTENT_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return true
  }
  return (
    trimmed.length <= 24 &&
    /(就这个|就这样|确认创建|创建这个角色)/.test(trimmed) &&
    !/修改|换|不要/.test(trimmed)
  )
}

function parseJsonLoose(block: string): unknown {
  const source = block
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  try {
    return JSON.parse(source)
  } catch {
    const start = source.indexOf('{')
    const end = source.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    try {
      return JSON.parse(source.slice(start, end + 1))
    } catch {
      return null
    }
  }
}

export type AssistantTurnEffects = {
  draft: CharacterDraft | null
  createRequested: boolean
}

export type ParsedAssistantReply = {
  text: string
  draft: CharacterDraft | null
  createRequested: boolean
}

/** 合并工具调用产生的副作用与正文兜底标记 */
export function parseAssistantReply(
  responseText: string,
  effects?: AssistantTurnEffects,
): ParsedAssistantReply {
  let visible = responseText
  let createRequested = Boolean(effects?.createRequested) || CREATE_TAG_RE.test(visible)
  visible = visible.replace(CREATE_TAG_RE, '').trim()

  let draft: CharacterDraft | null = effects?.draft ?? null

  if (!draft) {
    for (const pattern of DRAFT_TAG_PATTERNS) {
      const match = pattern.exec(visible)
      if (!match) continue
      const parsed = normalizeCharacterDraft(parseJsonLoose(match[1]))
      visible = visible.replace(match[0], '').trim()
      if (parsed) {
        draft = parsed
      } else {
        visible = [
          visible,
          '这次草稿没有整理完整，直接告诉我重来一版就行，不用重复前面的想法。',
        ]
          .filter(Boolean)
          .join('\n\n')
      }
      break
    }
  } else {
    // 工具已交付草稿时，清理模型可能顺手带出的冗余标记
    for (const pattern of DRAFT_TAG_PATTERNS) {
      visible = visible.replace(pattern, '').trim()
    }
  }

  if (draft && !visible) {
    visible = '我按你的想法整理了一版角色草稿，看看合不合心意，直接点下面创建或者继续改都行。'
  }
  if (!draft && createRequested && !visible) {
    visible = '好嘞，这就帮你把角色建出来。'
  }

  return { text: visible, draft, createRequested }
}

/** 按模式取角色开场白 */
export function openingTextForContact(
  contact: Contact,
  mode: 'im' | 'scene',
): string {
  if (mode === 'scene') {
    return (
      contact.greetingScene?.trim() ||
      contact.greeting?.trim() ||
      `你好，我是${contact.name}。`
    )
  }
  const im = normalizeImGreeting(
    contact.greeting?.trim() || contact.greetingScene?.trim() || '',
  )
  return im || `嗨，我是${contact.name}`
}

/** 把一条草稿消息总结成发回给小助手的上下文文本，让后续修改记得之前的设定 */
export function formatDraftForContext(
  messageContent: string,
  draft: CharacterDraft,
): string {
  const summary = [
    messageContent.trim(),
    `[角色草稿（${draft.status === 'created' ? '已创建' : '待确认'}）：${draft.name}]`,
    `简介：${draft.subtitle} / ${draft.bio}`,
    `共用人设：${draft.characterPrompt}`,
    draft.imPrompt ? `线上人设：${draft.imPrompt}` : '',
    draft.scenePrompt ? `线下人设：${draft.scenePrompt}` : '',
    `线上开场：${draft.greeting}`,
    `线下开场：${draft.greetingScene}`,
  ]
    .filter(Boolean)
    .join('\n')
  return summary
}
