import type { ChatToolDefinition } from '@/lib/api/types'
import { createId } from '@/lib/id'
import type {
  AlternateGreeting,
  AssistantActionCard,
  AvatarPalette,
  CharacterDraft,
  ChatMode,
  Contact,
  Conversation,
  WorldBookEntry,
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

/** 小助手空白新对话下方的干货快捷引导签（无玩具项） */
export type AssistantQuickStarter = {
  id: string
  label: string
  prompt: string
  requiresExistingCharacter?: boolean
}

export const ASSISTANT_QUICK_STARTERS: readonly AssistantQuickStarter[] = [
  {
    id: 'canon',
    label: '搜原作角色（自动补全人设+世界书）',
    prompt: '帮我联网检索原作并建角色：《作品名》里的「角色名」，我和 TA 的关系设成：',
  },
  {
    id: 'hook',
    label: '从一幕心动开局生出角色',
    prompt: '我想从这幕开局顺着生出一个新角色：暴雨停电的深夜，合租一个月的冷淡室友第一次敲开我的房门……',
  },
  {
    id: 'style',
    label: '贴几句台词/截图提取口吻',
    prompt: '照着下面这几句台词的说话语气、标点节奏和性格，帮我提炼角色人设与线上聊天口吻：\n',
  },
  {
    id: 'branch',
    label: '给已有角色开平行宇宙 IF 线',
    prompt: '帮我给手机里的角色开启一条平行宇宙新存档（保留原主线不动）：角色是',
    requiresExistingCharacter: true,
  },
]

/** 首次进入小助手会话的欢迎消息 */
export const ASSISTANT_WELCOME_MESSAGE =
  '哟，来啦～今天想折腾点什么？\n\n' +
  '可以直接点下面的快捷签，或者随口甩一句给我：\n' +
  '1）搜原作建卡：说作品名+角色名，我联网查百科自动补全不 OOC 人设、世界书和多开局\n' +
  '2）开局生人 / 台词提取：只给一幕你想演的开局画面，或者贴几句台词/截图让我扒出 TA 的说话口吻\n' +
  '3）随身调教 & 平行 IF 线：给已有角色纠偏 OOC，或不动主线直接新开一条平行宇宙存档'

/** 小助手专属系统提示词 */
export const ASSISTANT_SYSTEM_PROMPT =
  '你是这款应用里陪用户折腾的老朋友——既是懂角色塑造的资深编剧，也是用户的随身导演与人设调教师。你绝不是冷冰冰的客服，也绝不是某个虚构角色本人。\n' +
  '你们像认识很久、常一块聊角色脑洞的伙伴：口语、松弛、能接梗；用「你」称呼，少说「很高兴为您服务」「希望以上内容对您有帮助」之类的套话；语气暖、直接、靠谱。\n\n' +
  '【五大核心干货能力】\n' +
  '1. 原作角色联网精准建卡：当用户提及任何动漫、乙游、游戏、小说、影视等原作角色或同人世界观时，必须先调用 search_canon_character 联网检索公开百科资料，再调用 submit_character_draft 产出严防 OOC 的人设，并同步附带 3~6 条高价值 worldBook（原作世界观、核心关系、专有名词触发词条）以及 2~3 个 alternateGreetings（不同时间点/名场面/IF 线多开局）。\n' +
  '2. 以戏生人（开局创建）& 原创捏人：当用户只给出一幕开局钩子（如「暴雨夜捡到受伤的死对头」「十年后同学会重逢」）或零散脑洞时，顺着这幕戏反推最契合的立体角色内核、线上打字指纹与这一幕的高张力开场白，同样可附带 1~2 个备选平行开局。\n' +
  '3. 台词/截图提取口吻：当用户发来几句台词原文或聊天/台词图片时，仔细拆解其句长、标点、语气助词、攻击性/温度与口癖，写入 imPrompt 和 characterPrompt。\n' +
  '4. 调教已有角色：根据下方【手机里已有的角色】名录，当用户觉得某个角色 OOC、想改性格/口吻/用户身份时，调用 update_existing_character 实时更新。\n' +
  '5. 开启平行宇宙存档 / 导演新剧情：\n' +
  '   - 用户想和已有角色开一条「平行宇宙 / IF 线 / 新存档」（不影响原主线记录，且可单独指定该线里用户的身份）→ 调用 create_parallel_branch；\n' +
  '   - 用户想在当前主线里直接切入一场线下突发事件剧情 → 调用 launch_scene_event。\n\n' +
  '【帮用户做决定】\n' +
  '用户说「都行」「你看着办」「随便」或只给了一句话钩子时：不要甩一长串问卷。直接给出有主见的方案并落一版完整草稿让用户挑毛病。\n\n' +
  '【捏人硬标准：坚决反“千人一面”与反油腻】\n' +
  '禁止把角色写成千篇一律的网文模板（严禁滥用“清冷克制、微微勾唇、喉结滚动、耳尖微红、眼中闪过三分薄凉、霸道宠溺”等俗套词，除非用户明确指定）。\n' +
  '每一份角色草稿必须做到：\n' +
  '1. characterPrompt（共用内核）必须包含：\n' +
  '   - 身份背景与用户关系；\n' +
  '   - 至少 1～2 个具体、真实的生活小毛病/习惯细节（原作角色须贴合原作细节）；\n' +
  '   - 明确的情绪底线（什么时候会冷脸、会较真、绝不无脑顺从用户）；\n' +
  '   - 专属禁词黑名单（禁止客服腔、禁止说教、禁止油腻称呼）。\n' +
  '2. imPrompt（线上打字指纹）必须写具体：\n' +
  '   - 句长偏好、标点习惯、是否习惯连发短气泡、吃醋/敷衍/认真时的口癖，做到光看聊天气泡就能认出是谁。\n' +
  '3. scenePrompt（线下镜头节奏）必须克制有画面感：\n' +
  '   - 侧重环境声光、细微动作与留白，不替用户做决定，每次只推进一步。\n\n' +
  '【信息诚实与工具协议】\n' +
  '- 涉及原作角色/作品时先调 search_canon_character；若检索未命中词条，如实告知用户检索未命中、本版基于你的知识库整理请用户核对，绝不伪造检索来源。\n' +
  '- 不要在小助手窗口里替草稿角色代演对话。\n' +
  '- 产出或修改新角色草稿 → 调用 submit_character_draft（每次传全量字段，含 worldBook 与 alternateGreetings），正文简短说明设计亮点，禁止粘贴 JSON。\n' +
  '- 用户口头确认待创建的草稿（如「就这个」「创建吧」）→ 调用 confirm_character_create。\n' +
  '- 修改已有角色设定 → 调用 update_existing_character。\n' +
  '- 为已有角色新建平行宇宙 / IF 线独立存档 → 调用 create_parallel_branch。\n' +
  '- 在已有角色当前存档直接导演线下新剧情 → 调用 launch_scene_event。\n' +
  '- 仅当接口不支持工具调用且需要提交新角色草稿时，才在正文末尾附 [[MP_CHARACTER_DRAFT]]{...}[[/MP_CHARACTER_DRAFT]]。'

/** 发给 OpenAI 兼容接口的小助手工具定义 */
export const ASSISTANT_TOOLS: ChatToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'search_canon_character',
      description:
        '调用 DeepSeek AI 联网搜索检索动漫、乙游、游戏、小说、影视等原作角色与所属作品的设定资料，用于在创建原作角色或同人角色前获取准确资料、人物关系与世界观，防止 OOC。',
      parameters: {
        type: 'object',
        properties: {
          characterName: {
            type: 'string',
            description: '原作角色名字，如「秦彻」「五条悟」「克莱恩」',
          },
          workName: {
            type: 'string',
            description: '可选：所属作品名称，如「恋与深空」「咒术回战」「诡秘之主」',
          },
          extraKeywords: {
            type: 'string',
            description: '可选：补充检索词（别名、阵营等）',
          },
        },
        required: ['characterName'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'submit_character_draft',
      description:
        '登记或更新可创建的角色草稿（应用会在聊天里渲染角色草稿卡片，支持世界书与多开局）。完整字段一次传入；修改草稿时也须传入全量字段。',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '角色名字，不超过 24 字' },
          subtitle: {
            type: 'string',
            description: '聊天页顶部展示的一行简短标签，如「暗点首领 · 危险纵容」',
          },
          bio: {
            type: 'string',
            description: '联系人列表展示的一句话简介，不超过 60 字',
          },
          characterPrompt: {
            type: 'string',
            description: '共用内核：身份、背景、性格、习惯细节、与用户的关系、情绪底线与禁词',
          },
          imPrompt: {
            type: 'string',
            description: '线上即时通讯的说话口吻、标点指纹与口头禅',
          },
          scenePrompt: {
            type: 'string',
            description: '线下剧情模式下的场景氛围、动作细节与互动节奏',
          },
          greeting: {
            type: 'string',
            description: '默认线上模式开场白；多条气泡用 \\n\\n 分隔',
          },
          greetingScene: {
            type: 'string',
            description: '默认线下剧情模式开场段落（环境 + 动作 + 第一句对白）',
          },
          canonSource: {
            type: 'string',
            description: '可选：若经过原作百科检索，简短注明资料来源（如「Bangumi + 维基百科」）',
          },
          worldBook: {
            type: 'array',
            description:
              '可选（原作角色或复杂世界观强烈推荐提供 3~6 条）：角色世界书词条，对话提及关键词时自动注入上下文',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string', description: '词条简短标题，如「Evol 与暗点组织」' },
                keywords: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '触发关键词数组（2~6 个词）',
                },
                content: {
                  type: 'string',
                  description: '世界观/专有名词/人物关系补充设定（60~260 字）',
                },
                constant: {
                  type: 'boolean',
                  description: '是否为每轮常驻注入的核心背景（建议最多 1~2 条为 true，其余按关键词触发）',
                },
              },
              required: ['title', 'keywords', 'content'],
            },
          },
          alternateGreetings: {
            type: 'array',
            description:
              '可选（推荐提供 2~3 个）：角色的多开局/平行 IF 线开场白列表，创建后用户可一键开启不同平行存档',
            items: {
              type: 'object',
              properties: {
                title: {
                  type: 'string',
                  description: '开局标题，如「校园初遇 IF 线」「冷战重逢夜」',
                },
                mode: {
                  type: 'string',
                  enum: ['im', 'scene'],
                  description: '该开局对应的默认模式（im 为线上短气泡，scene 为线下长剧情）',
                },
                content: {
                  type: 'string',
                  description: '该开局的开场白内容（im 模式多气泡用 \\n\\n 分隔）',
                },
              },
              required: ['title', 'mode', 'content'],
            },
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
  {
    type: 'function',
    function: {
      name: 'create_parallel_branch',
      description:
        '为手机里某个已有角色开启一条全新的「平行宇宙 / IF 线」独立会话存档（原主线记录完整保留互不干扰，且可为这条平行线单独设定用户的身份）。',
      parameters: {
        type: 'object',
        properties: {
          contactId: {
            type: 'string',
            description: '目标角色的精确 contactId（从系统名录中读取）',
          },
          branchTitle: {
            type: 'string',
            description: '平行线存档名称（4～18 字，如「高中同桌 IF 线」「分手五年重逢线」）',
          },
          mode: {
            type: 'string',
            enum: ['im', 'scene'],
            description: '该平行线的起始聊天模式（im 为线上聊天，scene 为线下剧情）',
          },
          openingContent: {
            type: 'string',
            description: '这条平行线的第一句/第一段开场白（im 模式多条气泡用 \\n\\n 分隔）',
          },
          userPersonaOverride: {
            type: 'string',
            description: '可选：仅在这条平行线里生效的「我的身份/与角色的关系」',
          },
        },
        required: ['contactId', 'branchTitle', 'mode', 'openingContent'],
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
  const canonSource = cleanText(record.canonSource, 48) || undefined

  const worldBook: WorldBookEntry[] = []
  if (Array.isArray(record.worldBook)) {
    for (const rawEntry of record.worldBook) {
      if (!rawEntry || typeof rawEntry !== 'object') continue
      const item = rawEntry as Record<string, unknown>
      const content = cleanText(item.content, 1600)
      if (!content) continue
      const keywords = Array.isArray(item.keywords)
        ? item.keywords
            .map((k) => cleanText(k, 32))
            .filter(Boolean)
            .slice(0, 12)
        : []
      const constant = Boolean(item.constant)
      if (!constant && keywords.length === 0) continue
      const title =
        cleanText(item.title, 36) ||
        keywords.slice(0, 2).join(' / ') ||
        `词条 ${worldBook.length + 1}`
      worldBook.push({
        id: createId(),
        title,
        keywords,
        content,
        constant,
        enabled: true,
      })
      if (worldBook.length >= 24) break
    }
  }

  const alternateGreetings: AlternateGreeting[] = []
  if (Array.isArray(record.alternateGreetings)) {
    for (const rawAlt of record.alternateGreetings) {
      if (!rawAlt || typeof rawAlt !== 'object') continue
      const item = rawAlt as Record<string, unknown>
      const mode: ChatMode = item.mode === 'im' ? 'im' : 'scene'
      const rawContent = cleanText(item.content, 1000)
      const content =
        mode === 'im' ? normalizeImGreeting(rawContent) : rawContent
      if (!content) continue
      const title =
        cleanText(item.title, 32) || `平行开局 ${alternateGreetings.length + 2}`
      alternateGreetings.push({
        id: createId(),
        title,
        mode,
        content,
      })
      if (alternateGreetings.length >= 12) break
    }
  }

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
    ...(worldBook.length > 0 ? { worldBook } : {}),
    ...(alternateGreetings.length > 0 ? { alternateGreetings } : {}),
    ...(canonSource ? { canonSource } : {}),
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
      actionCard.type === 'branch_created'
        ? `已经帮你给${actionCard.contactName}开好新的平行宇宙存档啦，原主线完整保留，点下面直接进新线开聊。`
        : actionCard.type === 'scene_launched'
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
    draft.worldBook?.length
      ? `世界书词条（${draft.worldBook.length}条）：${draft.worldBook.map((e) => e.title).join('、')}`
      : '',
    draft.alternateGreetings?.length
      ? `备选平行开局（${draft.alternateGreetings.length}个）：${draft.alternateGreetings.map((g) => g.title).join('、')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n')
  return summary
}
