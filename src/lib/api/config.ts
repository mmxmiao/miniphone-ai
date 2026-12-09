import { kvDelete, kvGet, kvSet } from '@/lib/db'

import type { ApiConfig, VisionMode } from './types'

const API_CONFIG_KEY = 'apiConfig'
const API_CONFIG_VERSION = 1

export const DEFAULT_BASE_URL = 'https://api.openai.com/v1'
export const DEFAULT_MODEL = 'gpt-4o-mini'

export type ApiProviderPreset = {
  id: string
  label: string
  tag: string
  baseUrl: string
  defaultModel: string
  suggestedModels: readonly string[]
  hint: string
}

export const API_PROVIDER_PRESETS: readonly ApiProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    tag: '中文文笔强',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    hint: '国内直连、高性价比，日常线上与剧情描写都很顺滑',
  },
  {
    id: 'siliconflow',
    label: '硅基流动',
    tag: '国内直连',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    suggestedModels: [
      'deepseek-ai/DeepSeek-V3',
      'Qwen/Qwen2.5-72B-Instruct',
      'deepseek-ai/DeepSeek-R1',
    ],
    hint: '国内免代理直连，聚合主流开源模型，注册常送体验额度',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    tag: '聚合旗舰',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'anthropic/claude-sonnet-4',
    suggestedModels: [
      'anthropic/claude-sonnet-4',
      'google/gemini-2.5-flash',
      'deepseek/deepseek-chat-v3-0324',
    ],
    hint: '一个 Key 切换 Claude / Gemini / DeepSeek 等全系模型',
  },
  {
    id: 'moonshot',
    label: 'Kimi',
    tag: '长记忆稳',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-auto',
    suggestedModels: ['moonshot-v1-auto', 'kimi-k2-0711-preview'],
    hint: '月之暗面官方接口，中文对话自然、长上下文稳定',
  },
  {
    id: 'zhipu',
    label: '智谱 AI',
    tag: '轻量快速',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    suggestedModels: ['glm-4-flash', 'glm-4-plus'],
    hint: 'GLM-4-Flash 响应极快且门槛低，适合轻体验测试',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    tag: '官方标准',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    hint: '标准 OpenAI 接口；也可填入你自己的兼容中转地址',
  },
]

export function matchProviderPreset(baseUrl: string): ApiProviderPreset | undefined {
  const normalized = baseUrl.trim().replace(/\/+$/, '').toLowerCase()
  return API_PROVIDER_PRESETS.find(
    (item) => item.baseUrl.replace(/\/+$/, '').toLowerCase() === normalized,
  )
}

export const DEFAULT_API_DRAFT: ApiConfig = {
  baseUrl: DEFAULT_BASE_URL,
  apiKey: '',
  model: DEFAULT_MODEL,
  stream: true,
  vision: 'auto',
  temperature: null,
  searchApiKey: '',
}

type StoredApiConfig = ApiConfig & { version: number }

function isVisionMode(value: unknown): value is VisionMode {
  return value === 'auto' || value === 'on' || value === 'off'
}

function parseTemperature(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return null
  return Math.min(2, Math.max(0, parsed))
}

/** 把任意输入整理成合法配置；缺少必填项时返回 null */
export function normalizeApiConfig(raw: unknown): ApiConfig | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Partial<Record<keyof ApiConfig, unknown>>

  const baseUrl = typeof data.baseUrl === 'string' ? data.baseUrl.trim() : ''
  const apiKey = typeof data.apiKey === 'string' ? data.apiKey.trim() : ''
  const model = typeof data.model === 'string' ? data.model.trim() : ''
  if (!baseUrl || !apiKey || !model) return null
  const searchApiKey =
    typeof data.searchApiKey === 'string' ? data.searchApiKey.trim() : ''

  return {
    baseUrl,
    apiKey,
    model,
    stream: data.stream !== false,
    vision: isVisionMode(data.vision) ? data.vision : 'auto',
    temperature: parseTemperature(data.temperature),
    ...(searchApiKey ? { searchApiKey } : {}),
  }
}

export type ApiConfigErrors = Partial<Record<'baseUrl' | 'apiKey' | 'model', string>>

/** 表单校验，返回字段级错误；空对象表示通过 */
export function validateApiConfigDraft(draft: {
  baseUrl: string
  apiKey: string
  model: string
}): ApiConfigErrors {
  const errors: ApiConfigErrors = {}

  const baseUrl = draft.baseUrl.trim()
  if (!baseUrl) {
    errors.baseUrl = '请填写接口地址'
  } else {
    try {
      const url = new URL(baseUrl)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        errors.baseUrl = '接口地址需以 http:// 或 https:// 开头'
      }
    } catch {
      errors.baseUrl = '接口地址格式不正确'
    }
  }

  if (!draft.apiKey.trim()) errors.apiKey = '请填写 Key'
  if (!draft.model.trim()) errors.model = '请填写模型名'
  return errors
}

export async function loadApiConfig(): Promise<ApiConfig | null> {
  const stored = await kvGet<StoredApiConfig>(API_CONFIG_KEY)
  if (!stored || stored.version !== API_CONFIG_VERSION) return null
  return normalizeApiConfig(stored)
}

export async function persistApiConfig(config: ApiConfig): Promise<void> {
  const payload: StoredApiConfig = { ...config, version: API_CONFIG_VERSION }
  await kvSet(API_CONFIG_KEY, payload)
}

export async function removeApiConfig(): Promise<void> {
  await kvDelete(API_CONFIG_KEY)
}

export function describeApiConfig(config: ApiConfig | null): string {
  if (!config) return '未配置'
  return config.stream ? `${config.model} · 流式` : config.model
}

const VISION_MODEL_PATTERN =
  /gpt-4o|gpt-4-turbo|gpt-4\.1|gpt-5|\bo[134]\b|vision|gemini|claude-(3|4|sonnet|opus|haiku)|qwen.*vl|qwen2-vl|deepseek-vl|glm-4v|internvl|pixtral|4o/i

export function supportsVision(config: ApiConfig): boolean {
  if (config.vision === 'on') return true
  if (config.vision === 'off') return false
  return VISION_MODEL_PATTERN.test(config.model)
}
