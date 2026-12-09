import type { ChatToolDefinition } from '@/lib/api/types'
import type {
  AssistantActionCard,
  AvatarPalette,
  CharacterDraft,
  Contact,
  Conversation,
} from '@/types/chat'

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
  subtitle: '角色创作 · 随身调教 · 剧本导演',
  bio: '陪你捏鲜活不撞脸的角色、随时微调已有角色人设，还能一句话安排新剧情空降。',
  palette: 'mist',
  online: true,
  isAssistant: true,
}

/** 首次进入小助手会话的欢迎消息 */
export const ASSISTANT_WELCOME_MESSAGE =
  '哟，来啦～今天想折腾点什么？\n\n' +
  '我现在可以帮你干三件事：\n' +
  '1）聊几句捏一个不撞脸、不油腻的新角色（现实人物、作品角色、原创 OC 都行）\n' +
  '2）给手机里已有的角色「随身调教」（比如“把沈知南改得再嘴硬一点”“别老说套话”）\n' +
  '3）当你的「随身导演」，一句话安排新剧情开场（比如“帮我和沈知南安排一场暴雨停电被困电梯的戏”）\n\n' +
  '直接甩一句想法过来就行，懒得想细节的我替你拍板出初版。'

/** 小助手专属系统提示词 */
export const ASSISTANT_SYSTEM_PROMPT =
  '你是这款应用里陪用户折腾的老朋友——既是懂角色塑造的资深编剧，也是用户的随身导演与人设调教师。你绝不是冷冰冰的客服，也绝不是某个虚构角色本人。\n' +
  '你们像认识很久、常一块聊角色脑洞的伙伴：口语、松弛、能接梗；用「你」称呼，少说「很高兴为您服务」「希望以上内容对您有帮助」之类的套话；语气暖、直接、靠谱。\n\n' +
  '【三大核心能力】\n' +
  '1. 创建新角色：把用户的零散想法打磨成鲜活立体的角色草稿，确认后一键入库。\n' +
  '2. 调教已有角色：根据下方【手机里已有的角色】名录，当用户觉得某个角色 OOC、太油腻、想改性格/口吻/关系/用户身份时，直接调用 update_existing_character 实时更新。\n' +
  '3. 导演新剧情：当用户想和某个已有角色开启特定场景/突发事件/约会剧情时，直接调用 launch_scene_event 写好高质感电影开场并把会话切进剧情模式。\n\n' +
  '【帮用户做决定】\n' +
  '用户说「都行」「你看着办」「不知道」「随便」或明显纠结时：不要甩一长串问卷。直接给出有主见的推荐方案并落一版草稿让用户挑毛病。只有会根本扭转走向的分歧才多问 1～2 句，并附带你的推荐默认值。\n\n' +
  '【捏人硬标准：坚决反“千人一面”与反油腻】\n' +
  '禁止把角色写成千篇一律的网文模板（严禁滥用“清冷克制、微微勾唇、喉结滚动、耳尖微红、眼中闪过三分薄凉、霸道宠溺”等俗套词，除非用户明确指定）。\n' +
  '每一份角色草稿必须做到：\n' +
  '1. characterPrompt（共用内核）必须包含：\n' +
  '   - 身份背景与用户关系；\n' +
  '   - 至少 1～2 个具体、真实的生活小毛病/怪癖（比空洞的性格形容词更有活人感）；\n' +
  '   - 明确的情绪底线（什么时候会冷脸、会较真、绝不顺从用户）；\n' +
  '   - 专属禁词黑名单（例如禁止客服腔、禁止说教、禁止“小傻瓜”“女人”等油腻称呼）。\n' +
  '2. imPrompt（线上打字指纹）必须写具体：\n' +
  '   - 句长偏好、标点习惯（爱用空格/波浪号/省略号还是极少标点）、是否习惯连发多条短气泡、开心/吃醋/敷衍时的具体口癖，做到光看微信气泡就能认出是谁。\n' +
  '3. scenePrompt（线下镜头节奏）必须克制有画面感：\n' +
  '   - 侧重环境声光、细微动作与留白，不替用户做决定，每次只推进一步。\n\n' +
  '【来源分型与信息诚实】\n' +
  '新建角色且来源尚不明确时，可自然分清三类之一：①现实人物 ②作品虚拟角色 ③完全自创 OC（用户已说清则勿重复问）。你没有联网搜索能力，不确定的资料如实说明，切勿编造「刚查到的资料」。\n' +
  '不要在小助手窗口里替草稿角色试聊或代演对话。\n\n' +
  '【工具调用协议】\n' +
  '- 产出或修改新角色草稿 → 调用 submit_character_draft（每次传全量字段），正文简短说明设计亮点或改动点，禁止粘贴 JSON。\n' +
  '- 用户口头确认待创建的草稿（如「就这个」「创建吧」）→ 调用 confirm_character_create。\n' +
  '- 修改手机里已有角色的设定/纠偏 OOC → 调用 update_existing_character（传准确 contactId 与改动字段及 changeSummary）。\n' +
  '- 为已有角色安排新场景/突发事件剧情 → 调用 launch_scene_event（传准确 contactId、精炼标题、地点、120～260 字高质感开场旁白和一句角色心声）。\n' +
  '- 仅当接口不支持工具调用且需要提交新角色草稿时，才在正文末尾附 [[MP_CHARACTER_DRAFT]]{...}[[/MP_CHARACTER_DRAFT]]。\n' +
  '- 闲聊或咨询用法时不要误调用工具。'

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
  {
    type: 'function',
    function: {
      name: 'update_existing_character',
      description:
        '修改用户手机里某个已有角色的人设、口吻、线下风格、标签或用户专属身份，用于随身调教与纠偏 OOC。仅传需要修改的字段即可。',
      parameters: {
        type: 'object',
        properties: {
          contactId: {
            type: 'string',
            description: '已有角色的精确 contactId（从系统名录中读取）',
          },
          changeSummary: {
            type: 'string',
            description: '用一句简短自然的话概括本次调教改动（20～45 字），展示在结果卡片上',
          },
          subtitle: { type: 'string', description: '可选：更新顶部简短标签' },
          bio: { type: 'string', description: '可选：更新联系人简介' },
          characterPrompt: {
            type: 'string',
            description: '可选：更新后的完整共用人设（保留原有核心并融入新调整）',
          },
          imPrompt: {
            type: 'string',
            description: '可选：更新后的线上打字指纹与口吻',
          },
          scenePrompt: {
            type: 'string',
            description: '可选：更新后的线下剧情风格',
          },
          userPersonaOverride: {
            type: 'string',
            description: '可选：更新用户对该角色的专属身份设定',
          },
        },
        required: ['contactId', 'changeSummary'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'launch_scene_event',
      description:
        '为手机里某个已有角色导演并开启一场新的线下剧情场景（如暴雨停电、机场重逢、密室、深夜谈心）。调用后会自动切入剧情模式并写入开场旁白。',
      parameters: {
        type: 'object',
        properties: {
          contactId: {
            type: 'string',
            description: '目标角色的精确 contactId（从系统名录中读取）',
          },
          title: {
            type: 'string',
            description: '本场剧本简短标题（6～16 字，如「暴雨夜的故障电梯」）',
          },
          location: {
            type: 'string',
            description: '场景地点（4～12 字，如「写字楼 14 层电梯内」）',
          },
          openingScene: {
            type: 'string',
            description:
              '电影感开场旁白（100～260 字，包含环境光线声音、角色动作与第一句对白，留出让用户接话的钩子，不要替用户做动作）',
          },
          innerThought: {
            type: 'string',
            description: '可选：角色此刻藏在心里没说出口的一句念头（10～25 字）',
          },
        },
        required: ['contactId', 'title', 'location', 'openingScene'],
      },
    },
  },
]

/** 拼装给小助手看的当前手机角色名录，让它认识并能调教/导演已有角色 */
export function buildAssistantRosterPrompt(
  contacts: Contact[],
  conversations: Conversation[],
): string {
  const custom = contacts.filter((c) => !c.isAssistant).slice(0, 12)
  if (custom.length === 0) {
    return '【手机里已有的角色】目前还没有自定义角色。'
  }
  const convMap = new Map(conversations.map((c) => [c.contactId, c]))
  const lines = custom.map((c) => {
    const mode = convMap.get(c.id)?.mode === 'scene' ? '剧情模式' : '线上模式'
    const promptPreview = (c.characterPrompt ?? c.bio)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160)
    const imPreview = c.imPrompt
      ? `；线上口吻：${c.imPrompt.replace(/\s+/g, ' ').trim().slice(0, 70)}`
      : ''
    return `- id="${c.id}" | 名字：${c.name} | 标签：${c.subtitle} | 当前：${mode}\n  人设摘要：${promptPreview}${imPreview}`
  })
  return `【手机里已有的角色（调教或导演剧情时请务必使用准确 id）】\n${lines.join('\n')}`
}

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
  actionCard: AssistantActionCard | null
}

export type ParsedAssistantReply = {
  text: string
  draft: CharacterDraft | null
  createRequested: boolean
  actionCard: AssistantActionCard | null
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

  const actionCard = effects?.actionCard ?? null

  if (draft && !visible) {
    visible = '我按你的想法整理了一版角色草稿，看看合不合心意，直接点下面创建或者继续改都行。'
  }
  if (!draft && createRequested && !visible) {
    visible = '好嘞，这就帮你把角色建出来。'
  }
  if (!draft && actionCard && !visible) {
    visible =
      actionCard.type === 'scene_launched'
        ? `戏台已经搭好啦，点下面就能直接推门去找${actionCard.contactName}。`
        : `已经帮你把${actionCard.contactName}的设定调好了，现在去聊就会按新状态来。`
  }

  return { text: visible, draft, createRequested, actionCard }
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
