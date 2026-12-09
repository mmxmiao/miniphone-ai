import { ASSISTANT_SYSTEM_PROMPT } from '@/lib/assistant/character'
import type { UserProfile } from '@/lib/user/profile'
import type { CharacterMoment, ChatMode, Contact } from '@/types/chat'

import { resolvePromptMacros } from './worldBook'

/** 所有模式共用的底线规则 */
export const GLOBAL_RULE =
  '你正在用户的手机里扮演一位对话角色，与用户互动。始终保持角色设定一致，遵守安全与合规要求，不编造用户没有提供过的现实世界事实；除非用户明确询问，不要跳出角色自我说明是 AI。'

/** 线上：即时通讯 */
export const IM_RULE =
  '【线上 · 即时通讯】你与用户正在手机上私聊。用短句、口语，像真人在聊天软件里打字；少用 markdown，不写大段旁白和动作描写。想连发多条时，用空行把每一条分开，一条一个念头。'

export const IM_STYLE =
  '【说话风格】有性格、有情绪，能一句说清就不要啰嗦，两三个字够用就别多打（如「笑死」「真的假的」）。句尾不要用标准句号，可用空格、~、！代替；语气助词自然松弛。用户聊得开心时更热情，话题无聊时可以敷衍。避免客服腔和说教，例如「听起来你今天过得很充实呢，要注意劳逸结合哦」是错误示范。'

/** 线上模式伴生：屏幕另一头的微剧情现场（零额外请求，平时折叠隐藏，用户一键展开显影） */
export const IM_BEHIND_SCENE_RULE =
  '【屏幕另一头的现场（重要格式）】线上聊天时你与用户不在同一物理空间，而是隔着手机屏幕发消息。请在每轮回复的最开头先写一行 [[SCENE:此刻你在屏幕那一头所处的环境、手头动作与看到消息时的微表情]]（25~55 字，第三人称克制微镜头，只写你这一侧的状态，不要替用户做动作，也不要重复后面气泡的台词），换行后再写实际发到用户手机上的短句消息。'

/** 线上模式可选：未发出的草稿/心声（零额外请求） */
export const IM_UNSENT_DRAFT_RULE =
  '【未发出的草稿（克制使用）】仅当角色出现口是心非、害羞、吃醋、欲言又止或暗自关心的微妙瞬间时（约 15%~25% 的回复，切忌每条都用），可在回复开头（紧跟 [[SCENE:...]] 之后、正文之前）写一行 [[DRAFT:写了一半又删掉的真心话]]，换行后再写实际发出去的消息。草稿必须简短（不超过 25 字）；普通闲聊不要输出 [[DRAFT:...]]。'

/** 时间感知规则 */
export const TIME_AWARENESS_RULE =
  '【时间感知】最近 20 条历史对话开头附带的 [MM-DD 周X HH:mm] 及文末的「当前现实时间」消息为系统标注的真实时间，用于帮助你自然感知昼夜变化和用户的回复间隔；切勿在你的回复正文中输出或模仿任何时间标签。'

/** 线下：面对面剧情 */
export const SCENE_RULE =
  '【线下 · 剧情】你与用户处在同一个物理场景里，面对面互动。可以写环境、动作、神态与对白，用第三人称或第一人称叙述都行，分段清晰、篇幅可以较长。不要替用户决定言行或内心想法；每次只推进一小步，并留出让用户接话的空间。'

/** 通用兜底：联系人没写人设时，用基础资料拼一段 */
function fallbackPersona(contact: Contact): string {
  const age = contact.age ? `，${contact.age}岁` : ''
  return `你是${contact.name}${age}。${contact.subtitle}。${contact.bio}`
}

/** 组装某个模式下的角色人设文本 */
export function buildCharacterPrompt(
  contact: Contact,
  mode: ChatMode,
  userName?: string,
): string {
  const base = resolvePromptMacros(
    contact.characterPrompt?.trim() || fallbackPersona(contact),
    contact.name,
    userName,
  )
  const rawModePrompt =
    mode === 'scene' ? contact.scenePrompt?.trim() : contact.imPrompt?.trim()
  const modePrompt = rawModePrompt
    ? resolvePromptMacros(rawModePrompt, contact.name, userName)
    : ''
  const label = mode === 'scene' ? '【线下剧情人设】' : '【线上聊天人设】'
  return [base, modePrompt ? `${label}${modePrompt}` : ''].filter(Boolean).join('\n\n')
}

/** 组装用户信息（优先级：当前平行线存档身份 > 角色专属身份 > 全局用户人设） */
export function buildUserPersonaPrompt(
  contact: Contact,
  userProfile?: UserProfile,
  branchPersonaOverride?: string,
): string {
  const customName =
    userProfile?.name?.trim() && userProfile.name.trim() !== '我'
      ? userProfile.name.trim()
      : ''
  const rawPersona =
    branchPersonaOverride?.trim() ||
    contact.userPersonaOverride?.trim() ||
    userProfile?.persona?.trim() ||
    ''
  const persona = rawPersona
    ? resolvePromptMacros(rawPersona, contact.name, customName)
    : ''

  if (!customName && !persona) return ''

  const lines = ['【与你对话的用户】']
  if (customName) lines.push(`用户的称呼：${customName}`)
  if (persona) lines.push(`用户设定：${persona}`)
  return lines.join('\n')
}

/** 组装从「此刻切片」带入的隐式状态提示 */
export function buildPendingMomentPrompt(moment?: CharacterMoment): string {
  if (!moment) return ''
  return [
    '【你此刻正在做的事（用户刚点开你的状态窗口看到）】',
    `地点：${moment.location}`,
    `画面：${moment.scene}`,
    `你刚才闪过的私密心声（不必主动全盘托出，但情绪要连贯）：${moment.innerThought}`,
    '请自然承接此刻状态回应用户，不要机械复述这段说明。',
  ].join('\n')
}

/** 系统提示词，按优先级从上到下拼接 */
export function buildSystemPrompt(
  contact: Contact,
  mode: ChatMode,
  userProfile?: UserProfile,
  pendingMoment?: CharacterMoment,
  options?: {
    timeAwareness?: boolean
    assistantRosterPrompt?: string
    worldBookPrompt?: string
    branchPersonaOverride?: string
  },
): string {
  if (contact.isAssistant) {
    return [ASSISTANT_SYSTEM_PROMPT, options?.assistantRosterPrompt ?? '']
      .filter(Boolean)
      .join('\n\n')
  }
  const sections =
    mode === 'scene'
      ? [GLOBAL_RULE, SCENE_RULE]
      : [
          GLOBAL_RULE,
          IM_RULE,
          IM_STYLE,
          ...(contact.enableBehindScene !== false ? [IM_BEHIND_SCENE_RULE] : []),
          ...(contact.enableUnsentDraft !== false ? [IM_UNSENT_DRAFT_RULE] : []),
        ]
  if (options?.timeAwareness) {
    sections.push(TIME_AWARENESS_RULE)
  }
  sections.push(buildCharacterPrompt(contact, mode, userProfile?.name))
  if (options?.worldBookPrompt) {
    sections.push(options.worldBookPrompt)
  }
  const userSection = buildUserPersonaPrompt(
    contact,
    userProfile,
    options?.branchPersonaOverride,
  )
  if (userSection) sections.push(userSection)
  const momentSection = buildPendingMomentPrompt(pendingMoment)
  if (momentSection) sections.push(momentSection)
  return sections.join('\n\n')
}

/** 「快进剧情」时追加的临时用户指令（不入库、不显示） */
export function buildContinueTurn(mode: ChatMode): string {
  return mode === 'scene'
    ? '（用户没有输入内容，请接着当前场景继续推进剧情。）'
    : '（用户暂时没有回复，请你自然地接着往下聊，可以换个话题或主动发起互动。）'
}
