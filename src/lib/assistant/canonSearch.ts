import type { ApiConfig } from '@/lib/api/types'
import { stripModelReply } from '@/lib/chat/text'

const DEEPSEEK_CHAT_URL = 'https://api.deepseek.com/v1/chat/completions'
const SEARCH_TIMEOUT_MS = 45_000

export interface CanonSearchInput {
  characterName: string
  workName?: string
  extraKeywords?: string
  config?: ApiConfig | null
  signal?: AbortSignal
}

export interface CanonSearchResult {
  found: boolean
  sources: string[]
  dossier: string
}

/**
 * 解析用于 DeepSeek 联网搜索的 Key 与接口地址：
 * 1. 优先使用用户在「API 设置」专门填写的 searchApiKey
 * 2. 若留空且当前主聊天接口本身就是 DeepSeek 官方接口，则自动复用主 apiKey
 */
export function resolveDeepSeekSearchAuth(
  config?: ApiConfig | null,
): { apiKey: string; endpoint: string } | null {
  if (!config) return null
  const dedicated = config.searchApiKey?.trim()
  if (dedicated) {
    return { apiKey: dedicated, endpoint: DEEPSEEK_CHAT_URL }
  }
  const normalizedBase = config.baseUrl.trim().replace(/\/+$/, '').toLowerCase()
  if (/^https:\/\/api\.deepseek\.com(\/v\d+)?$/i.test(normalizedBase)) {
    const key = config.apiKey.trim()
    if (key) {
      return { apiKey: key, endpoint: DEEPSEEK_CHAT_URL }
    }
  }
  return null
}

function createTimedSignal(external?: AbortSignal): {
  signal: AbortSignal
  cleanup: () => void
} {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS)
  const onAbort = () => controller.abort()
  if (external) {
    if (external.aborted) controller.abort()
    else external.addEventListener('abort', onAbort, { once: true })
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer)
      external?.removeEventListener('abort', onAbort)
    },
  }
}

async function callDeepSeekWebSearch(
  endpoint: string,
  apiKey: string,
  model: string,
  query: string,
  signal: AbortSignal,
): Promise<
  | { ok: true; text: string }
  | { ok: false; status?: number; message: string }
> {
  const response = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      stream: false,
      tools: [
        {
          type: 'deepseek_web_search',
          name: 'deepseek_web_search',
        },
      ],
      messages: [
        {
          role: 'system',
          content:
            '你是原作角色资料检索助手。请务必使用 deepseek_web_search 联网搜索目标角色及其所属作品的真实公开资料，整理成结构化设定摘要：\n' +
            '1. 角色全名、别名、身份阵营、外貌与标志性特征；\n' +
            '2. 核心性格、说话口吻/口癖、人物弧光与重要关系网；\n' +
            '3. 所属作品世界观关键名词（3~6 个专有名词解释）；\n' +
            '4. 2~3 个原作经典名场面或适合展开平行 IF 线的节点。\n' +
            '只陈述检索到的真实信息，未查到的细节直接说明未查到，不要编造。',
        },
        {
          role: 'user',
          content: query,
        },
      ],
    }),
  })

  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    let detail = raw.slice(0, 180)
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string } }
      if (parsed?.error?.message) detail = parsed.error.message
    } catch {
      // 保留截取原文
    }
    return {
      ok: false,
      status: response.status,
      message: detail || `HTTP ${response.status}`,
    }
  }

  const data = (await response.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string } }>
  } | null
  const text = stripModelReply(data?.choices?.[0]?.message?.content ?? '')
  if (!text) {
    return { ok: false, message: 'DeepSeek 搜索没有返回有效内容' }
  }
  return { ok: true, text }
}

/** 调用 DeepSeek AI 联网搜索 API 检索原作角色与世界观资料 */
export async function searchCanonCharacter(
  input: CanonSearchInput,
): Promise<CanonSearchResult> {
  const characterName = input.characterName.trim()
  const workName = (input.workName ?? '').replace(/[《》「」]/g, '').trim()
  const extra = (input.extraKeywords ?? '').trim()

  if (!characterName) {
    return {
      found: false,
      sources: [],
      dossier: '缺少角色名称，无法执行检索。',
    }
  }

  const auth = resolveDeepSeekSearchAuth(input.config)
  if (!auth) {
    return {
      found: false,
      sources: [],
      dossier:
        '当前尚未配置 DeepSeek 联网搜索 API Key。请告知用户：前往「设置 → API 设置」底部的「联网搜原作 · DeepSeek API Key」填入 Key（或将主接口切换为 DeepSeek），即可开启全网原作检索。本次若用户急着先聊，你可先询问是否由你按自身知识库暂拟一版草稿供核对。',
    }
  }

  const query = [
    `请联网检索角色「${characterName}」`,
    workName ? `（出自作品《${workName}》）` : '',
    extra ? `，补充关键词：${extra}` : '',
    '的完整原作设定、性格特征、说话口吻、核心人物关系与世界观专有名词。',
  ]
    .filter(Boolean)
    .join('')

  const timed = createTimedSignal(input.signal)
  try {
    let outcome = await callDeepSeekWebSearch(
      auth.endpoint,
      auth.apiKey,
      'deepseek-flash',
      query,
      timed.signal,
    )

    // 部分账号或兼容网关若暂未开通 deepseek-flash，降级尝试 deepseek-chat
    if (
      !outcome.ok &&
      (outcome.status === 400 || outcome.status === 404) &&
      !input.signal?.aborted
    ) {
      outcome = await callDeepSeekWebSearch(
        auth.endpoint,
        auth.apiKey,
        'deepseek-chat',
        query,
        timed.signal,
      )
    }

    if (!outcome.ok) {
      return {
        found: false,
        sources: [],
        dossier:
          `DeepSeek 联网搜索调用失败（${outcome.message}）。请如实告知用户检索失败原因（检查「设置 → API 设置」中的 DeepSeek API Key 或账户余额），切勿编造「刚查到的资料」。`,
      }
    }

    return {
      found: true,
      sources: ['DeepSeek AI 联网搜索'],
      dossier: [
        `已通过 DeepSeek AI 联网搜索获取「${workName ? `${workName} · ` : ''}${characterName}」的原作参考资料：`,
        outcome.text,
        '请基于以上检索资料提炼严防 OOC 的 characterPrompt、imPrompt、scenePrompt，同时生成 3~6 条高价值 worldBook 世界书词条，以及 2~3 个经典名场面/IF线 alternateGreetings 多开局，然后调用 submit_character_draft 提交草稿卡片（传入 canonSource: "DeepSeek 联网搜索"）。',
      ].join('\n\n'),
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : '网络请求异常'
    return {
      found: false,
      sources: [],
      dossier: `DeepSeek 联网搜索请求异常（${msg}）。请如实告知用户检查网络或 Key，切勿编造资料。`,
    }
  } finally {
    timed.cleanup()
  }
}
