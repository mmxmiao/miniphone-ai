import type { ChatMessage, Contact } from '@/types/chat'

const MAX_WORLDBOOK_CHARS = 3_600
const SCAN_RECENT_MESSAGES = 10

/** 将人设或世界书文本中的 {{char}} / {{user}} 动态替换为当前角色名与用户称呼 */
export function resolvePromptMacros(
  text: string,
  charName: string,
  userName?: string,
): string {
  if (!text) return ''
  const resolvedUser =
    userName?.trim() && userName.trim() !== '我' ? userName.trim() : '你'
  return text
    .replace(/\{\{\s*char\s*\}\}|<BOT>/gi, charName)
    .replace(/\{\{\s*user\s*\}\}|<USER>/gi, resolvedUser)
}

/**
 * 扫描近期对话与常驻标记，拼装命中的世界书（Lorebook）上下文段落。
 * 严格限制注入总字数，兼容大型酒馆角色卡而不爆 Token。
 */
export function buildMatchedWorldBookPrompt(
  contact: Contact,
  history: ChatMessage[],
  userName?: string,
): string {
  const entries = contact.worldBook
  if (!entries || entries.length === 0) return ''

  const haystack = history
    .filter((m) => m.role !== 'system' && m.content.trim().length > 0)
    .slice(-SCAN_RECENT_MESSAGES)
    .map((m) => `${m.content}\n${m.behindScene ?? ''}`)
    .join('\n')
    .toLowerCase()

  const matchedLines: string[] = []
  let usedChars = 0

  for (const entry of entries) {
    if (entry.enabled === false) continue
    const content = resolvePromptMacros(
      entry.content.trim(),
      contact.name,
      userName,
    )
    if (!content) continue

    const isHit =
      Boolean(entry.constant) ||
      entry.keywords.some((kw) => {
        const needle = kw.trim().toLowerCase()
        return needle.length > 0 && haystack.includes(needle)
      })

    if (!isHit) continue

    const header = entry.title.trim() ? `[${entry.title.trim()}] ` : ''
    const block = `${header}${content}`
    if (usedChars + block.length > MAX_WORLDBOOK_CHARS && matchedLines.length > 0) {
      break
    }
    matchedLines.push(block.slice(0, MAX_WORLDBOOK_CHARS))
    usedChars += block.length
  }

  if (matchedLines.length === 0) return ''
  return `【世界书与相关设定（自然融入认知，不要生硬背诵）】\n${matchedLines.join('\n\n')}`
}
