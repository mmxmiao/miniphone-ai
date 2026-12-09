import { stripModelReply } from '@/lib/chat/text'

import type {
  ApiConfig,
  ChatCompletionMessage,
  ChatResult,
  ChatToolDefinition,
  ModelListResult,
  ToolCall,
} from './types'

/** 非流式：整个请求的超时 */
const REQUEST_TIMEOUT_MS = 120_000
/** 流式：两个数据块之间允许的最长空闲时间 */
const STREAM_IDLE_TIMEOUT_MS = 90_000
const MODELS_TIMEOUT_MS = 20_000
const MAX_TOOL_ROUNDS = 4

export function apiRoot(baseUrl: string): string {
  return baseUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
}

export function chatCompletionsUrl(baseUrl: string): string {
  return `${apiRoot(baseUrl)}/chat/completions`
}

export function modelsUrl(baseUrl: string): string {
  return `${apiRoot(baseUrl)}/models`
}

/* ---------------------------------- 错误归类 --------------------------------- */

type ErrorBody = { error?: { message?: unknown } | string; message?: unknown }

function readErrorDetail(body: string): string {
  if (!body) return ''
  try {
    const data = JSON.parse(body) as ErrorBody
    if (typeof data.error === 'string') return data.error
    if (data.error && typeof data.error.message === 'string') {
      return data.error.message
    }
    if (typeof data.message === 'string') return data.message
  } catch {
    // 非 JSON 响应，直接截取原文
  }
  return body.slice(0, 200)
}

function httpErrorMessage(status: number, body: string): string {
  const detail = readErrorDetail(body)
  let summary: string
  if (status === 401 || status === 403) {
    summary = 'Key 无效或没有权限'
  } else if (status === 404) {
    summary = '接口地址或模型不存在，请检查接口地址与模型名'
  } else if (status === 429) {
    summary = '请求过于频繁或额度不足'
  } else if (status >= 500) {
    summary = '接口服务暂时异常'
  } else {
    summary = '接口返回错误'
  }
  return detail ? `${summary}（HTTP ${status}）：${detail}` : `${summary}（HTTP ${status}）`
}

function networkErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(raw)) {
    return '无法连接到接口：可能是网络问题，或该服务不允许浏览器直接访问（CORS）。请确认接口地址是完整的 https 地址。'
  }
  return raw || '网络请求失败'
}

/* ---------------------------------- 请求控制 --------------------------------- */

type AbortReason = 'user' | 'timeout'

/** 把外部取消信号与超时合并成一个 AbortController，并记录中断原因 */
function createRequestController(externalSignal?: AbortSignal) {
  const controller = new AbortController()
  let reason: AbortReason | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const abort = (why: AbortReason) => {
    if (reason) return
    reason = why
    controller.abort()
  }

  const onExternalAbort = () => abort('user')
  if (externalSignal) {
    if (externalSignal.aborted) abort('user')
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true })
  }

  return {
    signal: controller.signal,
    getReason: () => reason,
    /** 重置超时计时（流式每收到数据就刷新一次） */
    arm(ms: number) {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => abort('timeout'), ms)
    },
    dispose() {
      if (timer) clearTimeout(timer)
      externalSignal?.removeEventListener('abort', onExternalAbort)
    },
  }
}

/* ---------------------------------- 响应解析 --------------------------------- */

type RawContentPart = string | { type?: string; text?: string } | null | undefined

type RawToolCallDelta = {
  index?: number
  id?: string
  type?: string
  function?: { name?: string; arguments?: string }
}

function joinContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return (content as RawContentPart[])
    .map((part) => {
      if (!part) return ''
      if (typeof part === 'string') return part
      return part.type === 'text' && part.text ? part.text : ''
    })
    .join('')
}

type CompletionPayload = {
  choices?: Array<{
    message?: { content?: unknown; tool_calls?: RawToolCallDelta[] }
    delta?: { content?: unknown; tool_calls?: RawToolCallDelta[] }
    text?: unknown
  }>
}

function extractMessageText(data: CompletionPayload | null): string {
  const choice = data?.choices?.[0]
  if (!choice) return ''
  const fromMessage = joinContent(choice.message?.content ?? choice.delta?.content)
  if (fromMessage) return fromMessage
  return typeof choice.text === 'string' ? choice.text : ''
}

function extractDeltaText(data: CompletionPayload | null): string {
  const choice = data?.choices?.[0]
  if (!choice) return ''
  const fromDelta = joinContent(choice.delta?.content ?? choice.message?.content)
  if (fromDelta) return fromDelta
  return typeof choice.text === 'string' ? choice.text : ''
}

function normalizeToolCalls(raw: RawToolCallDelta[] | undefined): ToolCall[] {
  if (!raw || raw.length === 0) return []
  const out: ToolCall[] = []
  raw.forEach((item, index) => {
    const name = item?.function?.name?.trim()
    if (!name) return
    out.push({
      id: item.id?.trim() || `call_${index + 1}`,
      type: 'function',
      function: {
        name,
        arguments: item.function?.arguments ?? '{}',
      },
    })
  })
  return out
}

function mergeToolCallDeltas(
  slots: Array<ToolCall | undefined>,
  deltas: RawToolCallDelta[] | undefined,
): boolean {
  if (!deltas || deltas.length === 0) return false
  for (const delta of deltas) {
    const idx = typeof delta.index === 'number' ? delta.index : slots.length
    const slot =
      slots[idx] ??
      (slots[idx] = {
        id: '',
        type: 'function',
        function: { name: '', arguments: '' },
      })
    if (delta.id) slot.id = delta.id
    if (delta.function?.name) slot.function.name += delta.function.name
    if (delta.function?.arguments) {
      slot.function.arguments += delta.function.arguments
    }
  }
  return true
}

function finalizeToolCallSlots(slots: Array<ToolCall | undefined>): ToolCall[] {
  return slots
    .filter((slot): slot is ToolCall => Boolean(slot?.function.name.trim()))
    .map((slot, index) => ({
      id: slot.id || `call_${index + 1}`,
      type: 'function',
      function: {
        name: slot.function.name.trim(),
        arguments: slot.function.arguments || '{}',
      },
    }))
}

function parseSseLine(line: string): CompletionPayload | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith('data:')) return null
  const payload = trimmed.slice(5).trim()
  if (!payload || payload === '[DONE]') return null
  try {
    return JSON.parse(payload) as CompletionPayload
  } catch {
    return null
  }
}

/* ---------------------------------- 请求体 ----------------------------------- */

function buildRequestBody(
  config: ApiConfig,
  messages: ChatCompletionMessage[],
  stream: boolean,
  tools?: ChatToolDefinition[],
) {
  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    stream,
  }
  if (config.temperature !== null) body.temperature = config.temperature
  if (tools && tools.length > 0) {
    body.tools = tools
    body.tool_choice = 'auto'
  }
  return body
}

function requestHeaders(config: ApiConfig, stream: boolean): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${config.apiKey}`,
    ...(stream ? { Accept: 'text/event-stream' } : {}),
  }
}

/* ---------------------------------- 单步请求 --------------------------------- */

type StepOutcome =
  | { ok: true; text: string; toolCalls: ToolCall[] }
  | {
      ok: false
      code: 'network' | 'http' | 'timeout' | 'aborted'
      error: string
      status?: number
      rawBody?: string
      partial?: string
    }

async function runCompletionStep(
  config: ApiConfig,
  messages: ChatCompletionMessage[],
  tools: ChatToolDefinition[] | undefined,
  options: {
    signal?: AbortSignal
    onDelta?: (visibleText: string) => void
  },
): Promise<StepOutcome> {
  const stream = config.stream
  const request = createRequestController(options.signal)
  let accumulated = ''

  try {
    request.arm(stream ? STREAM_IDLE_TIMEOUT_MS : REQUEST_TIMEOUT_MS)

    const response = await fetch(chatCompletionsUrl(config.baseUrl), {
      method: 'POST',
      signal: request.signal,
      headers: requestHeaders(config, stream),
      body: JSON.stringify(buildRequestBody(config, messages, stream, tools)),
    })

    if (!response.ok) {
      const body = await response.text().catch(() => '')
      return {
        ok: false,
        code: 'http',
        status: response.status,
        rawBody: body,
        error: httpErrorMessage(response.status, body),
      }
    }

    const contentType = response.headers.get('content-type') ?? ''
    const canStream = stream && response.body && !/application\/json/i.test(contentType)

    if (!canStream) {
      const raw = await response.text()
      let data: CompletionPayload | null = null
      try {
        data = raw ? (JSON.parse(raw) as CompletionPayload) : null
      } catch {
        data = null
      }
      const text = stripModelReply(extractMessageText(data))
      const toolCalls = normalizeToolCalls(data?.choices?.[0]?.message?.tool_calls)
      if (text && toolCalls.length === 0) options.onDelta?.(text)
      return { ok: true, text, toolCalls }
    }

    const reader = response.body!.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    const toolSlots: Array<ToolCall | undefined> = []
    let sawToolDelta = false

    const consumeLines = (lines: string[]) => {
      let textChanged = false
      for (const line of lines) {
        const payload = parseSseLine(line)
        if (!payload) continue
        const choice = payload.choices?.[0]
        const deltaTools = choice?.delta?.tool_calls ?? choice?.message?.tool_calls
        if (mergeToolCallDeltas(toolSlots, deltaTools)) {
          sawToolDelta = true
        }
        const piece = extractDeltaText(payload)
        if (piece) {
          accumulated += piece
          textChanged = true
        }
      }
      if (textChanged && !sawToolDelta) {
        options.onDelta?.(stripModelReply(accumulated))
      }
    }

    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      request.arm(STREAM_IDLE_TIMEOUT_MS)
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      consumeLines(lines)
    }
    buffer += decoder.decode()
    if (buffer) consumeLines(buffer.split('\n'))

    return {
      ok: true,
      text: stripModelReply(accumulated),
      toolCalls: finalizeToolCallSlots(toolSlots),
    }
  } catch (error) {
    const reason = request.getReason()
    const partial = stripModelReply(accumulated)
    if (reason === 'user') {
      return { ok: false, code: 'aborted', error: '已停止生成', partial }
    }
    if (reason === 'timeout') {
      return {
        ok: false,
        code: 'timeout',
        error: '等待回复超时，请稍后重试',
        partial,
      }
    }
    return {
      ok: false,
      code: 'network',
      error: networkErrorMessage(error),
      partial,
    }
  } finally {
    request.dispose()
  }
}

/* ---------------------------------- 对外接口 --------------------------------- */

export type ChatCompletionOptions = {
  signal?: AbortSignal
  /** 流式时，每收到一批数据回调一次，参数为当前已累积的可见文本 */
  onDelta?: (visibleText: string) => void
  /** 可选工具列表（如小助手创建角色） */
  tools?: ChatToolDefinition[]
  /** 模型触发 tool_calls 时回调，返回给模型的 tool 文本结果 */
  onToolCall?: (name: string, argsRaw: string) => Promise<string> | string
}

/**
 * 调用 OpenAI 兼容的 POST /chat/completions。
 * 支持流式、非流式以及多步 Tool Calling；永远 resolve 为结构化结果，不向外抛异常。
 */
export async function requestChatCompletion(
  config: ApiConfig,
  messages: ChatCompletionMessage[],
  options: ChatCompletionOptions = {},
): Promise<ChatResult> {
  if (messages.length === 0) {
    return { ok: false, code: 'invalid_config', error: '没有可发送的消息内容' }
  }

  const working: ChatCompletionMessage[] = [...messages]
  let activeTools = options.tools && options.tools.length > 0 ? options.tools : undefined
  let foldedTrailingSystem = false
  let executedAnyTool = false

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const step = await runCompletionStep(config, working, activeTools, {
      signal: options.signal,
      onDelta: options.onDelta,
    })

    if (!step.ok) {
      // 某些接口不支持 tools 参数，首轮 400 时自动降级为不带 tools 重试
      if (
        round === 0 &&
        activeTools &&
        step.code === 'http' &&
        step.status === 400 &&
        /tool|function/i.test(step.rawBody ?? '')
      ) {
        activeTools = undefined
        continue
      }
      // 某些严格接口不允许末尾出现额外的 system 消息，400 时自动并入首条 system 重试
      if (
        !foldedTrailingSystem &&
        step.code === 'http' &&
        step.status === 400 &&
        working.slice(1).some((m) => m.role === 'system')
      ) {
        const extraSystems = working
          .slice(1)
          .filter((m) => m.role === 'system' && typeof m.content === 'string')
          .map((m) => String(m.content))
        if (extraSystems.length > 0 && working[0]?.role === 'system') {
          const rest = working.slice(1).filter((m) => m.role !== 'system')
          const baseSys = typeof working[0].content === 'string' ? working[0].content : ''
          working.splice(
            0,
            working.length,
            {
              role: 'system',
              content: [baseSys, ...extraSystems].filter(Boolean).join('\n\n'),
            },
            ...rest,
          )
          foldedTrailingSystem = true
          continue
        }
      }
      return {
        ok: false,
        code: step.code,
        error: step.error,
        partial: step.partial,
      }
    }

    if (step.toolCalls.length > 0 && options.onToolCall) {
      executedAnyTool = true
      working.push({
        role: 'assistant',
        content: step.text || null,
        tool_calls: step.toolCalls,
      })

      for (const call of step.toolCalls) {
        if (options.signal?.aborted) {
          return { ok: false, code: 'aborted', error: '已停止生成' }
        }
        const toolOutput = await options.onToolCall(
          call.function.name,
          call.function.arguments,
        )
        working.push({
          role: 'tool',
          tool_call_id: call.id,
          content: String(toolOutput),
        })
      }
      continue
    }

    if (!step.text) {
      if (executedAnyTool) {
        return { ok: true, text: '' }
      }
      return { ok: false, code: 'empty', error: '接口没有返回内容' }
    }
    return { ok: true, text: step.text }
  }

  return { ok: true, text: '' }
}

/** GET /models，用于设置页「查询模型」。用户主动触发，不会产生对话费用。 */
export async function listModels(
  config: Pick<ApiConfig, 'baseUrl' | 'apiKey'>,
  signal?: AbortSignal,
): Promise<ModelListResult> {
  const request = createRequestController(signal)
  try {
    request.arm(MODELS_TIMEOUT_MS)
    const response = await fetch(modelsUrl(config.baseUrl), {
      method: 'GET',
      signal: request.signal,
      headers: { Authorization: `Bearer ${config.apiKey}` },
    })
    const body = await response.text()
    if (!response.ok) {
      return { ok: false, error: httpErrorMessage(response.status, body) }
    }

    type ModelsPayload = { data?: Array<{ id?: unknown }> }
    let payload: ModelsPayload | null = null
    try {
      payload = body ? (JSON.parse(body) as ModelsPayload) : null
    } catch {
      payload = null
    }
    const ids = (payload?.data ?? [])
      .map((item) => (typeof item?.id === 'string' ? item.id : ''))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b))
    if (ids.length === 0) return { ok: false, error: '接口没有返回可用模型' }
    return { ok: true, models: ids }
  } catch (error) {
    if (request.getReason() === 'timeout') {
      return { ok: false, error: '查询超时，请检查接口地址' }
    }
    if (request.getReason() === 'user') {
      return { ok: false, error: '已取消' }
    }
    return { ok: false, error: networkErrorMessage(error) }
  } finally {
    request.dispose()
  }
}
