/** 是否把图片发给模型：auto 按模型名推断 */
export type VisionMode = 'auto' | 'on' | 'off'

export interface ApiConfig {
  /** 如 https://api.openai.com/v1，也可直接填到 /chat/completions */
  baseUrl: string
  apiKey: string
  model: string
  /** 是否使用 SSE 流式输出 */
  stream: boolean
  vision: VisionMode
  /** null 表示使用服务端默认温度 */
  temperature: number | null
  /** 可选：专用于「联网搜原作角色」的 DeepSeek API Key；留空时若主接口为 DeepSeek 会自动复用 */
  searchApiKey?: string
}

export type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

export interface ToolCall {
  id: string
  type: 'function'
  function: {
    name: string
    arguments: string
  }
}

export interface ChatToolDefinition {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

export type ChatCompletionMessage =
  | { role: 'system' | 'user'; content: string | ChatContentPart[] }
  | {
      role: 'assistant'
      content: string | ChatContentPart[] | null
      tool_calls?: ToolCall[]
    }
  | { role: 'tool'; tool_call_id: string; content: string }

export type ApiErrorCode =
  | 'network'
  | 'http'
  | 'timeout'
  | 'aborted'
  | 'empty'
  | 'invalid_config'

export type ChatResult =
  | { ok: true; text: string }
  | {
      ok: false
      code: ApiErrorCode
      error: string
      /** 流式过程中被中断时，已收到的可见文本 */
      partial?: string
    }

export type ModelListResult =
  | { ok: true; models: string[] }
  | { ok: false; error: string }
