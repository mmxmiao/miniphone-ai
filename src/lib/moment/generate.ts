import { requestChatCompletion } from '@/lib/api/openai'
import type { ApiConfig, ChatCompletionMessage } from '@/lib/api/types'
import {
  buildCharacterPrompt,
  buildUserPersonaPrompt,
} from '@/lib/context/prompts'
import { createId } from '@/lib/id'
import type { UserProfile } from '@/lib/user/profile'
import type { CharacterMoment, ChatMessage, Contact } from '@/types/chat'

/** 此刻切片缓存有效期：3 小时，避免反复消耗用户 API */
export const MOMENT_TTL_MS = 3 * 60 * 60 * 1000

export function isMomentFresh(
  moment: CharacterMoment | undefined,
  now = Date.now(),
): boolean {
  if (!moment) return false
  return now - moment.generatedAt < MOMENT_TTL_MS
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

function dayPeriod(hour: number): string {
  if (hour < 5) return '凌晨'
  if (hour < 8) return '清晨'
  if (hour < 11) return '上午'
  if (hour < 13) return '中午'
  if (hour < 17) return '下午'
  if (hour < 19) return '傍晚'
  if (hour < 23) return '夜晚'
  return '深夜'
}

export function formatMomentClock(timestamp: number): string {
  const d = new Date(timestamp)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${dayPeriod(d.getHours())} ${hh}:${mm}`
}

function formatRealTimeContext(timestamp: number): string {
  const d = new Date(timestamp)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${WEEKDAYS[d.getDay()]} ${dayPeriod(d.getHours())} ${hh}:${mm}`
}

function summarizeRecentChat(history: ChatMessage[], contactName: string): string {
  const valid = history
    .filter(
      (m) =>
        m.kind === 'text' &&
        m.status === 'done' &&
        m.role !== 'system' &&
        m.content.trim().length > 0,
    )
    .slice(-6)
  if (valid.length === 0) return ''
  const lines = valid.map((m) => {
    const speaker = m.role === 'user' ? '用户' : contactName
    const text = m.content.replace(/\s+/g, ' ').trim().slice(0, 80)
    return `${speaker}：${text}`
  })
  return `【最近你们的聊天片段（自然承接情绪，不要硬背）】\n${lines.join('\n')}`
}

function parseMomentJson(raw: string): {
  location: string
  scene: string
  innerThought: string
} | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Record<
        string,
        unknown
      >
      const scene = typeof parsed.scene === 'string' ? parsed.scene.trim() : ''
      if (scene) {
        const location =
          typeof parsed.location === 'string' && parsed.location.trim()
            ? parsed.location.trim().slice(0, 20)
            : '此刻'
        const innerThought =
          typeof parsed.innerThought === 'string' && parsed.innerThought.trim()
            ? parsed.innerThought.trim().slice(0, 60)
            : '不知道你现在在干嘛。'
        return {
          location,
          scene: scene.slice(0, 320),
          innerThought,
        }
      }
    } catch {
      // 走纯文本兜底
    }
  }
  const fallback = cleaned.replace(/\s+/g, ' ').trim()
  if (!fallback) return null
  return {
    location: '此刻',
    scene: fallback.slice(0, 220),
    innerThought: '好像有点想找你聊两句。',
  }
}

export type GenerateMomentResult =
  | { ok: true; moment: CharacterMoment }
  | { ok: false; error: string }

export async function generateCharacterMoment(input: {
  contact: Contact
  config: ApiConfig
  userProfile?: UserProfile
  recentHistory: ChatMessage[]
  signal?: AbortSignal
}): Promise<GenerateMomentResult> {
  const { contact, config, userProfile, recentHistory, signal } = input
  const now = Date.now()

  const personaSection = buildCharacterPrompt(contact, 'scene')
  const userSection = buildUserPersonaPrompt(contact, userProfile)
  const chatSection = summarizeRecentChat(recentHistory, contact.name)

  const systemPrompt = [
    '你是角色「此刻切片」镜头生成器。用户刚刚点开了角色的状态窗口，想偷偷看看 TA 此刻正在做什么。',
    '请严格贴合角色人设、当前真实时段，以及最近聊天残留的情绪，输出一个极简、有电影感和活人感的瞬间。',
    '禁止输出多余解释，只返回一个 JSON 对象，字段如下：',
    '- location: 简短地点标签（4~12 字，如「便利店玻璃窗边」「排练室角落」「书桌台灯下」）',
    '- scene: 2~3 句第三人称微镜头描写（55~115 字），写光线、声音、动作与神态，克制高级、有呼吸感，不要俗套网文腔，不要直接替用户做动作',
    '- innerThought: 一句角色此刻没说出口的真实心声（10~28 字，第一人称口语，带一点微妙情绪或悄悄惦记用户，不要说教）',
    personaSection,
    userSection,
    chatSection,
  ]
    .filter(Boolean)
    .join('\n\n')

  const messages: ChatCompletionMessage[] = [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `当前现实时间是：${formatRealTimeContext(now)}。请生成「${contact.name}」此刻正在做什么的 JSON 切片。`,
    },
  ]

  const result = await requestChatCompletion(
    { ...config, stream: false },
    messages,
    { signal },
  )

  if (!result.ok) {
    return { ok: false, error: result.error }
  }

  const parsed = parseMomentJson(result.text)
  if (!parsed) {
    return { ok: false, error: '没能生成此刻切片，请点刷新重试' }
  }

  return {
    ok: true,
    moment: {
      id: createId(),
      contactId: contact.id,
      location: parsed.location,
      scene: parsed.scene,
      innerThought: parsed.innerThought,
      generatedAt: now,
    },
  }
}
