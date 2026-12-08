import { kvDelete, kvGet, kvSet } from '@/lib/db'

import type { ApiConfig, VisionMode } from './types'

const API_CONFIG_KEY = 'apiConfig'
const API_CONFIG_VERSION = 1

export const DEFAULT_BASE_URL = 'https://api.openai.com/v1'
export const DEFAULT_MODEL = 'gpt-4o-mini'

export const DEFAULT_API_DRAFT: ApiConfig = {
  baseUrl: DEFAULT_BASE_URL,
  apiKey: '',
  model: DEFAULT_MODEL,
  stream: true,
  vision: 'auto',
  temperature: null,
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

  return {
    baseUrl,
    apiKey,
    model,
    stream: data.stream !== false,
    vision: isVisionMode(data.vision) ? data.vision : 'auto',
    temperature: parseTemperature(data.temperature),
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
