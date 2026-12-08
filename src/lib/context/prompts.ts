import { ASSISTANT_SYSTEM_PROMPT } from '@/lib/assistant/character'
import type { ChatMode, Contact } from '@/types/chat'

/** 所有模式共用的底线规则 */
export const GLOBAL_RULE =
  '你正在用户的手机里扮演一位对话角色，与用户互动。始终保持角色设定一致，遵守安全与合规要求，不编造用户没有提供过的现实世界事实；除非用户明确询问，不要跳出角色自我说明是 AI。'

/** 线上：即时通讯 */
export const IM_RULE =
  '【线上 · 即时通讯】你与用户正在手机上私聊。用短句、口语，像真人在聊天软件里打字；少用 markdown，不写大段旁白和动作描写。想连发多条时，用空行把每一条分开，一条一个念头。'

export const IM_STYLE =
  '【说话风格】有性格、有情绪，能一句说清就不要啰嗦，两三个字够用就别多打（如「笑死」「真的假的」）。句尾不要用标准句号，可用空格、~、！代替；语气助词自然松弛。用户聊得开心时更热情，话题无聊时可以敷衍。避免客服腔和说教，例如「听起来你今天过得很充实呢，要注意劳逸结合哦」是错误示范。'

/** 线下：面对面剧情 */
export const SCENE_RULE =
  '【线下 · 剧情】你与用户处在同一个物理场景里，面对面互动。可以写环境、动作、神态与对白，用第三人称或第一人称叙述都行，分段清晰、篇幅可以较长。不要替用户决定言行或内心想法；每次只推进一小步，并留出让用户接话的空间。'

/** 通用兜底：联系人没写人设时，用基础资料拼一段 */
function fallbackPersona(contact: Contact): string {
  const age = contact.age ? `，${contact.age}岁` : ''
  return `你是${contact.name}${age}。${contact.subtitle}。${contact.bio}`
}

/** 组装某个模式下的角色人设文本 */
export function buildCharacterPrompt(contact: Contact, mode: ChatMode): string {
  const base = contact.characterPrompt?.trim() || fallbackPersona(contact)
  const modePrompt =
    mode === 'scene' ? contact.scenePrompt?.trim() : contact.imPrompt?.trim()
  const label = mode === 'scene' ? '【线下剧情人设】' : '【线上聊天人设】'
  return [base, modePrompt ? `${label}${modePrompt}` : ''].filter(Boolean).join('\n\n')
}

/** 系统提示词，按优先级从上到下拼接 */
export function buildSystemPrompt(contact: Contact, mode: ChatMode): string {
  if (contact.isAssistant) {
    return ASSISTANT_SYSTEM_PROMPT
  }
  const sections =
    mode === 'scene'
      ? [GLOBAL_RULE, SCENE_RULE]
      : [GLOBAL_RULE, IM_RULE, IM_STYLE]
  sections.push(buildCharacterPrompt(contact, mode))
  return sections.join('\n\n')
}

/** 「快进剧情」时追加的临时用户指令（不入库、不显示） */
export function buildContinueTurn(mode: ChatMode): string {
  return mode === 'scene'
    ? '（用户没有输入内容，请接着当前场景继续推进剧情。）'
    : '（用户暂时没有回复，请你自然地接着往下聊，可以换个话题或主动发起互动。）'
}
