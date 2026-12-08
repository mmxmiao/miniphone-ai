import { ChevronLeft, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { AppViewport } from '@/components/shell/AppViewport'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  DEFAULT_API_DRAFT,
  normalizeApiConfig,
  validateApiConfigDraft,
  type ApiConfigErrors,
} from '@/lib/api/config'
import { listModels } from '@/lib/api/openai'
import type { ApiConfig, VisionMode } from '@/lib/api/types'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settingsStore'

const VISION_OPTIONS: ReadonlyArray<{ value: VisionMode; label: string }> = [
  { value: 'auto', label: '自动' },
  { value: 'on', label: '开启' },
  { value: 'off', label: '关闭' },
]

type Draft = {
  baseUrl: string
  apiKey: string
  model: string
  stream: boolean
  vision: VisionMode
  temperature: string
}

function toDraft(config: ApiConfig | null): Draft {
  const source = config ?? DEFAULT_API_DRAFT
  return {
    baseUrl: source.baseUrl,
    apiKey: source.apiKey,
    model: source.model,
    stream: source.stream,
    vision: source.vision,
    temperature: source.temperature === null ? '' : String(source.temperature),
  }
}

const FIELD_CLASS =
  'h-11 w-full rounded-xl bg-secondary px-3.5 text-[16px] text-foreground outline-none transition-shadow placeholder:text-muted-foreground/75 focus:ring-1 focus:ring-primary/25'

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label className="mb-1.5 block text-[13px] font-medium text-foreground/85">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-[12.5px] text-destructive">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[12.5px] leading-snug text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
}

function ApiSettingsForm() {
  const navigate = useNavigate()
  const apiConfig = useSettingsStore((s) => s.apiConfig)
  const saveApiConfig = useSettingsStore((s) => s.saveApiConfig)
  const clearApiConfig = useSettingsStore((s) => s.clearApiConfig)

  const [draft, setDraft] = useState<Draft>(() => toDraft(apiConfig))
  const [errors, setErrors] = useState<ApiConfigErrors>({})
  const [showKey, setShowKey] = useState(false)
  const [models, setModels] = useState<string[]>([])
  const [modelsStatus, setModelsStatus] = useState<
    { type: 'idle' } | { type: 'loading' } | { type: 'error'; message: string }
  >({ type: 'idle' })
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const modelsAbortRef = useRef<AbortController | null>(null)

  useEffect(() => () => modelsAbortRef.current?.abort(), [])

  function patch(next: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...next }))
    setNotice(null)
  }

  async function handleFetchModels() {
    const fieldErrors = validateApiConfigDraft({ ...draft, model: 'x' })
    if (fieldErrors.baseUrl || fieldErrors.apiKey) {
      setErrors(fieldErrors)
      return
    }
    modelsAbortRef.current?.abort()
    const controller = new AbortController()
    modelsAbortRef.current = controller

    setErrors({})
    setModelsStatus({ type: 'loading' })
    const result = await listModels(
      { baseUrl: draft.baseUrl, apiKey: draft.apiKey.trim() },
      controller.signal,
    )
    if (controller.signal.aborted) return
    if (result.ok) {
      setModels(result.models)
      setModelsStatus({ type: 'idle' })
    } else {
      setModels([])
      setModelsStatus({ type: 'error', message: result.error })
    }
  }

  async function handleSave() {
    const fieldErrors = validateApiConfigDraft(draft)
    setErrors(fieldErrors)
    if (Object.keys(fieldErrors).length > 0) return

    const config = normalizeApiConfig({
      ...draft,
      temperature: draft.temperature.trim() === '' ? null : draft.temperature,
    })
    if (!config) return

    setSaving(true)
    try {
      await saveApiConfig(config)
      setDraft(toDraft(config))
      setNotice('已保存')
    } catch (error) {
      console.error('[miniphone-ai] 保存 API 配置失败', error)
      setNotice('保存失败：浏览器存储不可用')
    } finally {
      setSaving(false)
    }
  }

  async function handleClear() {
    await clearApiConfig()
    setDraft(toDraft(null))
    setModels([])
    setErrors({})
    setNotice('已清除配置')
  }

  return (
    <>
      <header
        className="flex shrink-0 items-center gap-1 px-3 pb-3"
        style={{ paddingTop: 'max(0.7rem, var(--safe-top))' }}
      >
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="返回"
          className="flex size-9 items-center justify-center rounded-full text-foreground transition-colors active:bg-secondary"
        >
          <ChevronLeft className="size-[22px] stroke-[1.9]" />
        </button>
        <h1 className="text-[20px] font-bold tracking-[-0.02em] text-foreground">
          API 设置
        </h1>
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-5 px-6 pb-10">
          <p className="rounded-2xl bg-secondary/65 px-4 py-3 text-[12.5px] leading-[1.6] text-muted-foreground">
            填写兼容 OpenAI 格式的接口。请求由浏览器直接发往你填写的地址，
            Key 仅保存在本机浏览器（IndexedDB）中，不会上传到其他服务器。
            发送消息会按该服务商的计费规则产生费用。
          </p>

          <Field
            label="接口地址"
            error={errors.baseUrl}
            hint="例如 https://api.openai.com/v1，会自动拼接 /chat/completions"
          >
            <input
              type="url"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              value={draft.baseUrl}
              onChange={(e) => patch({ baseUrl: e.target.value })}
              placeholder="https://api.openai.com/v1"
              className={FIELD_CLASS}
            />
          </Field>

          <Field label="API Key" error={errors.apiKey}>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                value={draft.apiKey}
                onChange={(e) => patch({ apiKey: e.target.value })}
                placeholder="sk-…"
                className={cn(FIELD_CLASS, 'pr-11')}
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? '隐藏 Key' : '显示 Key'}
                className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground active:bg-background"
              >
                {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </Field>

          <Field label="模型" error={errors.model}>
            <input
              type="text"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              value={draft.model}
              onChange={(e) => patch({ model: e.target.value })}
              placeholder="gpt-4o-mini"
              className={FIELD_CLASS}
            />

            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={handleFetchModels}
                disabled={modelsStatus.type === 'loading'}
                className="flex h-8 items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[13px] font-medium text-foreground/85 transition-transform active:scale-95 disabled:opacity-60"
              >
                {modelsStatus.type === 'loading' ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : null}
                获取模型列表
              </button>
              <span className="text-[12px] text-muted-foreground">
                仅查询模型名，不产生对话费用
              </span>
            </div>

            {modelsStatus.type === 'error' ? (
              <p className="mt-2 text-[12.5px] leading-snug text-destructive">
                {modelsStatus.message}
              </p>
            ) : null}

            {models.length > 0 ? (
              <div className="mt-2.5 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                {models.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch({ model: id })}
                    className={cn(
                      'rounded-full px-3 py-1 text-[12.5px] transition-colors',
                      id === draft.model
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary text-foreground/80 active:bg-secondary/70',
                    )}
                  >
                    {id}
                  </button>
                ))}
              </div>
            ) : null}
          </Field>

          <div className="flex items-center justify-between gap-4 rounded-2xl bg-secondary/65 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[15px] font-medium text-foreground">流式输出</p>
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                逐字显示回复；不支持时可关闭
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.stream}
              onClick={() => patch({ stream: !draft.stream })}
              className={cn(
                'relative h-7 w-12 shrink-0 rounded-full transition-colors',
                draft.stream ? 'bg-primary' : 'bg-border',
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 left-0.5 size-6 rounded-full bg-background shadow-sm transition-transform',
                  draft.stream && 'translate-x-5',
                )}
              />
            </button>
          </div>

          <Field
            label="图片识别"
            hint="自动：按模型名判断是否支持看图。每次最多携带最近 3 张图片以控制费用。"
          >
            <div className="flex gap-1.5 rounded-xl bg-secondary p-1">
              {VISION_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => patch({ vision: option.value })}
                  className={cn(
                    'h-9 flex-1 rounded-lg text-[14px] font-medium transition-colors',
                    draft.vision === option.value
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </Field>

          <Field label="温度（可选）" hint="0 ~ 2，留空使用服务商默认值">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={2}
              step={0.1}
              value={draft.temperature}
              onChange={(e) => patch({ temperature: e.target.value })}
              placeholder="默认"
              className={FIELD_CLASS}
            />
          </Field>

          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-[15px] font-semibold text-primary-foreground transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              保存
            </button>
            {apiConfig ? (
              <button
                type="button"
                onClick={handleClear}
                className="h-11 w-full rounded-full text-[14px] font-medium text-destructive transition-colors active:bg-destructive/10"
              >
                清除配置
              </button>
            ) : null}
            {notice ? (
              <p className="text-center text-[13px] text-muted-foreground" role="status">
                {notice}
              </p>
            ) : null}
          </div>
        </div>
      </ScrollArea>
    </>
  )
}

export function ApiSettingsPage() {
  const loaded = useSettingsStore((s) => s.loaded)

  return (
    <AppViewport>
      {loaded ? <ApiSettingsForm /> : <div className="flex-1 bg-background" />}
    </AppViewport>
  )
}
