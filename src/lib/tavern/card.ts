import { normalizeImGreeting, paletteForName } from '@/lib/assistant/character'
import { createId } from '@/lib/id'
import type {
  AlternateGreeting,
  AvatarPalette,
  ChatMode,
  Contact,
  WorldBookEntry,
} from '@/types/chat'

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

export interface ParsedTavernCard {
  name: string
  subtitle: string
  bio: string
  palette: AvatarPalette
  characterPrompt: string
  imPrompt: string
  scenePrompt: string
  greeting: string
  greetingScene: string
  initialMode: ChatMode
  worldBook: WorldBookEntry[]
  alternateGreetings: AlternateGreeting[]
  avatarBlob?: Blob
}

/* ------------------------------ PNG 二进制读写 ------------------------------ */

function isPngBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false
  for (let i = 0; i < 8; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false
  }
  return true
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  )
}

function writeUint32BE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = (value >>> 24) & 0xff
  target[offset + 1] = (value >>> 16) & 0xff
  target[offset + 2] = (value >>> 8) & 0xff
  target[offset + 3] = value & 0xff
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function decodeBase64Utf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '')
  const binary = atob(cleaned)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder('utf-8').decode(bytes)
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

async function inflateBytes(compressed: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format)
      const writer = ds.writable.getWriter()
      const copy = new Uint8Array(compressed.byteLength)
      copy.set(compressed)
      void writer.write(copy)
      void writer.close()
      const buf = await new Response(ds.readable).arrayBuffer()
      return new Uint8Array(buf)
    } catch {
      // 尝试下一种格式
    }
  }
  return null
}

/** 从 PNG tEXt / iTXt / zTXt 块提取酒馆角色卡 JSON 字符串（优先 ccv3，其次 chara） */
async function extractJsonFromPng(bytes: Uint8Array): Promise<string | null> {
  if (!isPngBytes(bytes)) return null
  const ascii = new TextDecoder('latin1')
  const utf8 = new TextDecoder('utf-8')
  const found = new Map<string, string>()

  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = readUint32BE(bytes, offset)
    const type = ascii.decode(bytes.subarray(offset + 4, offset + 8))
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd + 4 > bytes.length) break

    const chunk = bytes.subarray(dataStart, dataEnd)

    if (type === 'tEXt') {
      const nul = chunk.indexOf(0)
      if (nul > 0) {
        const keyword = ascii.decode(chunk.subarray(0, nul)).toLowerCase()
        if (keyword === 'chara' || keyword === 'ccv3') {
          const text = ascii.decode(chunk.subarray(nul + 1))
          found.set(keyword, text)
        }
      }
    } else if (type === 'zTXt') {
      const nul = chunk.indexOf(0)
      if (nul > 0 && nul + 2 <= chunk.length) {
        const keyword = ascii.decode(chunk.subarray(0, nul)).toLowerCase()
        if (keyword === 'chara' || keyword === 'ccv3') {
          const inflated = await inflateBytes(chunk.subarray(nul + 2))
          if (inflated) {
            found.set(keyword, utf8.decode(inflated))
          }
        }
      }
    } else if (type === 'iTXt') {
      const nul = chunk.indexOf(0)
      if (nul > 0 && nul + 3 <= chunk.length) {
        const keyword = ascii.decode(chunk.subarray(0, nul)).toLowerCase()
        if (keyword === 'chara' || keyword === 'ccv3') {
          const compFlag = chunk[nul + 1]
          let cursor = nul + 3
          // 跳过 language tag 与 translated keyword 两个以 0 结尾的字段
          const langEnd = chunk.indexOf(0, cursor)
          if (langEnd >= 0) {
            cursor = langEnd + 1
            const transEnd = chunk.indexOf(0, cursor)
            if (transEnd >= 0) {
              cursor = transEnd + 1
              const body = chunk.subarray(cursor)
              if (compFlag === 1) {
                const inflated = await inflateBytes(body)
                if (inflated) found.set(keyword, utf8.decode(inflated))
              } else {
                found.set(keyword, utf8.decode(body))
              }
            }
          }
        }
      }
    } else if (type === 'IEND') {
      break
    }

    offset = dataEnd + 4
  }

  const rawPayload = found.get('ccv3') ?? found.get('chara')
  if (!rawPayload) return null

  const trimmed = rawPayload.trim()
  if (trimmed.startsWith('{')) return trimmed
  try {
    return decodeBase64Utf8(trimmed)
  } catch {
    return null
  }
}

/** 将角色卡 JSON 以 Base64 写入 PNG 的 tEXt(chara) 块，完整兼容 SillyTavern 与本应用 */
function injectCharaChunkIntoPng(
  pngBytes: Uint8Array,
  cardJson: string,
): Uint8Array {
  const ascii = new TextEncoder()
  const keyword = ascii.encode('chara')
  const base64Bytes = ascii.encode(encodeBase64Utf8(cardJson))

  const chunkData = new Uint8Array(keyword.length + 1 + base64Bytes.length)
  chunkData.set(keyword, 0)
  chunkData[keyword.length] = 0
  chunkData.set(base64Bytes, keyword.length + 1)

  const typeBytes = ascii.encode('tEXt')
  const crcInput = new Uint8Array(4 + chunkData.length)
  crcInput.set(typeBytes, 0)
  crcInput.set(chunkData, 4)
  const crc = crc32(crcInput)

  const fullChunk = new Uint8Array(12 + chunkData.length)
  writeUint32BE(fullChunk, 0, chunkData.length)
  fullChunk.set(typeBytes, 4)
  fullChunk.set(chunkData, 8)
  writeUint32BE(fullChunk, 8 + chunkData.length, crc)

  // 移除已有同名 chara tEXt 块，并在 IEND 前插入新块
  const chunks: Uint8Array[] = [pngBytes.subarray(0, 8)]
  const latin1 = new TextDecoder('latin1')
  let inserted = false
  let offset = 8

  while (offset + 12 <= pngBytes.length) {
    const length = readUint32BE(pngBytes, offset)
    const type = latin1.decode(pngBytes.subarray(offset + 4, offset + 8))
    const end = offset + 12 + length
    if (end > pngBytes.length) break

    if (type === 'tEXt') {
      const data = pngBytes.subarray(offset + 8, offset + 8 + length)
      const nul = data.indexOf(0)
      const kw = nul > 0 ? latin1.decode(data.subarray(0, nul)).toLowerCase() : ''
      if (kw === 'chara') {
        offset = end
        continue
      }
    }

    if (type === 'IEND' && !inserted) {
      chunks.push(fullChunk)
      inserted = true
    }

    chunks.push(pngBytes.subarray(offset, end))
    offset = end
    if (type === 'IEND') break
  }

  if (!inserted) chunks.push(fullChunk)

  const totalLength = chunks.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(totalLength)
  let pos = 0
  for (const part of chunks) {
    out.set(part, pos)
    pos += part.length
  }
  return out
}

/* ------------------------------ 字段清洗与映射 ------------------------------ */

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function cleanCardMacros(text: string, charName: string): string {
  if (!text) return ''
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\{\{\s*char\s*\}\}|<BOT>/gi, charName)
    .replace(/<USER>/gi, '{{user}}')
    .trim()
}

/** 判断一段开场白更偏「线下剧情长叙事」还是「线上短消息」 */
export function inferGreetingMode(text: string): ChatMode {
  const trimmed = text.trim()
  if (!trimmed) return 'im'
  if (
    trimmed.length > 95 ||
    /[*＊].+[*＊]/.test(trimmed) ||
    /[“”「」].+[“”「」]/.test(trimmed)
  ) {
    return 'scene'
  }
  return 'im'
}

function summarizeGreetingTitle(content: string, index: number): string {
  const firstLine = content
    .replace(/[*＊"“”「」]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14)
  return firstLine ? `开局 ${index} · ${firstLine}…` : `开局 ${index}`
}

function parseWorldBook(
  rawBook: unknown,
  charName: string,
): WorldBookEntry[] {
  if (!rawBook || typeof rawBook !== 'object') return []
  const bookObj = rawBook as Record<string, unknown>
  const rawEntries = bookObj.entries

  let list: unknown[] = []
  if (Array.isArray(rawEntries)) {
    list = rawEntries
  } else if (rawEntries && typeof rawEntries === 'object') {
    list = Object.values(rawEntries as Record<string, unknown>)
  }

  const out: WorldBookEntry[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    if (rec.enabled === false || rec.disable === true) continue

    const content = cleanCardMacros(asString(rec.content), charName)
    if (!content) continue

    const keys = [
      ...(Array.isArray(rec.keys) ? rec.keys : []),
      ...(Array.isArray(rec.key) ? rec.key : []),
      ...(Array.isArray(rec.secondary_keys) ? rec.secondary_keys : []),
      ...(Array.isArray(rec.keysecondary) ? rec.keysecondary : []),
    ]
      .map((k) => cleanCardMacros(asString(k), charName))
      .filter(Boolean)

    const constant = Boolean(rec.constant)
    if (!constant && keys.length === 0) continue

    const title =
      cleanCardMacros(asString(rec.comment) || asString(rec.name), charName) ||
      keys.slice(0, 2).join(' / ') ||
      `设定词条 ${out.length + 1}`

    out.push({
      id: createId(),
      title: title.slice(0, 40),
      keywords: Array.from(new Set(keys)).slice(0, 16),
      content: content.slice(0, 2400),
      constant,
      enabled: true,
    })

    if (out.length >= 60) break
  }

  return out
}

function parseCardObject(raw: unknown): Omit<ParsedTavernCard, 'avatarBlob'> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('角色卡 JSON 格式无效')
  }
  const root = raw as Record<string, unknown>
  const data =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root

  const extensions =
    data.extensions && typeof data.extensions === 'object'
      ? (data.extensions as Record<string, unknown>)
      : {}
  const mpExt =
    extensions.miniphone && typeof extensions.miniphone === 'object'
      ? (extensions.miniphone as Record<string, unknown>)
      : null

  const name = (asString(data.name) || asString(root.name)).slice(0, 24)
  if (!name) {
    throw new Error('角色卡缺少角色名字（name 字段）')
  }

  const description = cleanCardMacros(
    asString(data.description) || asString(root.description),
    name,
  )
  const personality = cleanCardMacros(
    asString(data.personality) || asString(root.personality),
    name,
  )
  const scenario = cleanCardMacros(
    asString(data.scenario) || asString(root.scenario),
    name,
  )
  const mesExample = cleanCardMacros(
    asString(data.mes_example) || asString(root.mes_example),
    name,
  )
  const systemPrompt = cleanCardMacros(asString(data.system_prompt), name)
  const postHistory = cleanCardMacros(
    asString(data.post_history_instructions),
    name,
  )
  const creatorNotes = cleanCardMacros(
    asString(data.creator_notes) || asString(root.creatorcomment),
    name,
  )

  const promptSections: string[] = []
  if (mpExt && asString(mpExt.characterPrompt)) {
    promptSections.push(cleanCardMacros(asString(mpExt.characterPrompt), name))
  } else {
    if (description) promptSections.push(description)
    if (personality) promptSections.push(`【性格特征】\n${personality}`)
    if (scenario) promptSections.push(`【背景情境】\n${scenario}`)
    if (systemPrompt) promptSections.push(`【扮演准则】\n${systemPrompt}`)
    if (postHistory) promptSections.push(`【补充要求】\n${postHistory}`)
    if (mesExample) {
      promptSections.push(`【台词与互动示例】\n${mesExample.slice(0, 2800)}`)
    }
  }

  const characterPrompt = promptSections.join('\n\n').slice(0, 16_000) || `你是${name}。`
  const imPrompt = mpExt ? cleanCardMacros(asString(mpExt.imPrompt), name) : ''
  const scenePrompt = mpExt
    ? cleanCardMacros(asString(mpExt.scenePrompt), name)
    : ''

  const firstMes = cleanCardMacros(
    asString(data.first_mes) || asString(root.first_mes),
    name,
  )
  const firstMode = inferGreetingMode(firstMes)

  const greeting =
    mpExt && asString(mpExt.greeting)
      ? normalizeImGreeting(cleanCardMacros(asString(mpExt.greeting), name))
      : firstMode === 'im' && firstMes
        ? normalizeImGreeting(firstMes)
        : `在吗？我是${name}`

  const greetingScene =
    mpExt && asString(mpExt.greetingScene)
      ? cleanCardMacros(asString(mpExt.greetingScene), name)
      : firstMes || greeting

  const tags = Array.isArray(data.tags)
    ? data.tags.map((t) => asString(t)).filter(Boolean)
    : []

  const subtitle =
    (mpExt && asString(mpExt.subtitle)) ||
    (tags.length > 0 ? tags.slice(0, 3).join(' · ').slice(0, 40) : '') ||
    personality.replace(/\s+/g, ' ').slice(0, 24) ||
    '酒馆导入角色'

  const bio =
    (mpExt && asString(mpExt.bio)) ||
    creatorNotes.replace(/\s+/g, ' ').slice(0, 72) ||
    description.replace(/\s+/g, ' ').slice(0, 72) ||
    `导入自角色卡「${name}」`

  const worldBook = parseWorldBook(
    data.character_book ?? root.character_book,
    name,
  )

  const alternateGreetings: AlternateGreeting[] = []
  if (mpExt && Array.isArray(mpExt.alternateGreetings)) {
    for (const item of mpExt.alternateGreetings) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      const content = cleanCardMacros(asString(rec.content), name)
      if (!content) continue
      const mode: ChatMode = rec.mode === 'im' ? 'im' : inferGreetingMode(content)
      alternateGreetings.push({
        id: createId(),
        title: asString(rec.title).slice(0, 36) || summarizeGreetingTitle(content, alternateGreetings.length + 2),
        content,
        mode,
      })
    }
  } else if (Array.isArray(data.alternate_greetings)) {
    data.alternate_greetings.forEach((rawGreeting, idx) => {
      const content = cleanCardMacros(asString(rawGreeting), name)
      if (!content) return
      const mode = inferGreetingMode(content)
      alternateGreetings.push({
        id: createId(),
        title: summarizeGreetingTitle(content, idx + 2),
        content: mode === 'im' ? normalizeImGreeting(content) : content,
        mode,
      })
    })
  }

  return {
    name,
    subtitle: subtitle.slice(0, 40),
    bio: bio.slice(0, 80),
    palette: paletteForName(name),
    characterPrompt,
    imPrompt,
    scenePrompt,
    greeting,
    greetingScene,
    initialMode: firstMes ? firstMode : 'im',
    worldBook,
    alternateGreetings: alternateGreetings.slice(0, 24),
  }
}

/** 解析用户上传的酒馆 PNG 或 JSON 角色卡文件 */
export async function parseTavernCardFile(file: File): Promise<ParsedTavernCard> {
  const lower = file.name.toLowerCase()
  const isPng = file.type === 'image/png' || lower.endsWith('.png')

  if (isPng) {
    const buffer = await file.arrayBuffer()
    const bytes = new Uint8Array(buffer)
    const jsonText = await extractJsonFromPng(bytes)
    if (!jsonText) {
      throw new Error('这张 PNG 图片里没有检测到酒馆角色卡数据（缺少 chara / ccv3 元数据）')
    }
    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(jsonText)
    } catch {
      throw new Error('角色卡内嵌的 JSON 数据损坏，无法解析')
    }
    const card = parseCardObject(parsedJson)
    return {
      ...card,
      avatarBlob: new Blob([bytes], { type: 'image/png' }),
    }
  }

  const text = await file.text()
  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(text)
  } catch {
    throw new Error('不是合法的 JSON 角色卡文件')
  }
  return parseCardObject(parsedJson)
}

/* ------------------------------ 导出角色名片 / V2 卡 ------------------------------ */

export function buildTavernV2CardObject(contact: Contact) {
  return {
    spec: 'chara_card_v2',
    spec_version: '2.0',
    data: {
      name: contact.name,
      description: contact.characterPrompt ?? '',
      personality: contact.subtitle ?? '',
      scenario: contact.scenePrompt ?? '',
      first_mes: contact.greetingScene || contact.greeting || '',
      mes_example: '',
      creator_notes: contact.bio ?? '',
      system_prompt: '',
      post_history_instructions: '',
      alternate_greetings: (contact.alternateGreetings ?? []).map((g) => g.content),
      tags: contact.subtitle
        ? contact.subtitle
            .split(/[·/、,\s]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      creator: 'miniphone-ai',
      character_version: '1.0',
      character_book:
        contact.worldBook && contact.worldBook.length > 0
          ? {
              name: `${contact.name}的世界书`,
              entries: contact.worldBook.map((entry, idx) => ({
                id: idx + 1,
                keys: entry.keywords,
                secondary_keys: [],
                comment: entry.title,
                content: entry.content,
                constant: Boolean(entry.constant),
                selective: false,
                insertion_order: 100,
                enabled: entry.enabled !== false,
                position: 'before_char',
              })),
            }
          : undefined,
      extensions: {
        miniphone: {
          subtitle: contact.subtitle,
          bio: contact.bio,
          palette: contact.palette,
          characterPrompt: contact.characterPrompt,
          imPrompt: contact.imPrompt,
          scenePrompt: contact.scenePrompt,
          greeting: contact.greeting,
          greetingScene: contact.greetingScene,
          alternateGreetings: contact.alternateGreetings,
        },
      },
    },
  }
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const lines: string[] = []
  let current = ''

  for (const ch of clean) {
    const candidate = current + ch
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current)
      current = ch
      if (lines.length >= maxLines) {
        const last = lines[lines.length - 1]
        lines[lines.length - 1] = `${last.slice(0, Math.max(1, last.length - 1))}…`
        return lines
      }
    } else {
      current = candidate
    }
  }
  if (current && lines.length < maxLines) lines.push(current)
  return lines
}

async function renderEditorialCardPngBytes(
  contact: Contact,
  avatarBlob?: Blob,
): Promise<Uint8Array> {
  const width = 720
  const height = 960
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持 Canvas 导出')

  // 纯白轻奢杂志底色 + 柔和香槟光晕
  ctx.fillStyle = '#FAF8F7'
  ctx.fillRect(0, 0, width, height)

  const glow = ctx.createRadialGradient(width - 80, 90, 20, width - 80, 90, 340)
  glow.addColorStop(0, 'rgba(231, 198, 192, 0.42)')
  glow.addColorStop(1, 'rgba(231, 198, 192, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)

  // 内框卡片
  ctx.fillStyle = '#FFFFFF'
  ctx.strokeStyle = '#ECE8E6'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(44, 44, width - 88, height - 88, 36)
  ctx.fill()
  ctx.stroke()

  // 顶部报头
  ctx.fillStyle = '#B57D70'
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
  ctx.fillText('MINIPHONE · CHARACTER CARD', 88, 106)

  // 头像圆圈
  const avatarX = 148
  const avatarY = 210
  const avatarR = 58
  ctx.save()
  ctx.beginPath()
  ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()

  let drewAvatar = false
  if (avatarBlob) {
    try {
      const bitmap = await createImageBitmap(avatarBlob)
      const scale = Math.max(
        (avatarR * 2) / bitmap.width,
        (avatarR * 2) / bitmap.height,
      )
      const dw = bitmap.width * scale
      const dh = bitmap.height * scale
      ctx.drawImage(bitmap, avatarX - dw / 2, avatarY - dh / 2, dw, dh)
      bitmap.close()
      drewAvatar = true
    } catch {
      drewAvatar = false
    }
  }
  if (!drewAvatar) {
    ctx.fillStyle = '#EAD1CD'
    ctx.fillRect(avatarX - avatarR, avatarY - avatarR, avatarR * 2, avatarR * 2)
    ctx.fillStyle = '#5A3E3B'
    ctx.font = '700 44px -apple-system, "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(contact.name.slice(0, 1), avatarX, avatarY + 2)
  }
  ctx.restore()

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  // 角色名与标签
  ctx.fillStyle = '#141416'
  ctx.font = '700 38px -apple-system, "PingFang SC", sans-serif'
  ctx.fillText(contact.name.slice(0, 12), 232, 202)

  ctx.fillStyle = '#8E8E93'
  ctx.font = '500 22px -apple-system, "PingFang SC", sans-serif'
  ctx.fillText((contact.subtitle || '自定义角色').slice(0, 20), 232, 240)

  // 简介区
  let cursorY = 322
  ctx.fillStyle = '#18181B'
  ctx.font = '400 23px -apple-system, "PingFang SC", sans-serif'
  const bioLines = wrapCanvasLines(
    ctx,
    contact.bio || contact.characterPrompt || '',
    width - 176,
    3,
  )
  for (const line of bioLines) {
    ctx.fillText(line, 88, cursorY)
    cursorY += 36
  }

  // 开场白预览框
  cursorY += 20
  ctx.fillStyle = '#F6F4F3'
  ctx.beginPath()
  ctx.roundRect(84, cursorY, width - 168, 280, 24)
  ctx.fill()

  ctx.fillStyle = '#8C5A56'
  ctx.font = '600 19px -apple-system, "PingFang SC", sans-serif'
  ctx.fillText('OPENING PREVIEW · 初遇开场', 114, cursorY + 44)

  ctx.fillStyle = '#27272A'
  ctx.font = '400 22px -apple-system, "PingFang SC", sans-serif'
  const openingPreview = contact.greetingScene || contact.greeting || ''
  const openingLines = wrapCanvasLines(ctx, openingPreview, width - 228, 5)
  let openY = cursorY + 88
  for (const line of openingLines) {
    ctx.fillText(line, 114, openY)
    openY += 36
  }

  // 底部元数据统计（世界书 + 多开局）
  const wbCount = contact.worldBook?.filter((e) => e.enabled !== false).length ?? 0
  const altCount = (contact.alternateGreetings?.length ?? 0) + 1
  ctx.fillStyle = '#8E8E93'
  ctx.font = '500 19px -apple-system, "PingFang SC", sans-serif'
  ctx.fillText(
    `内嵌设定卡 · ${altCount} 个开局${wbCount > 0 ? ` · ${wbCount} 条世界书` : ''}`,
    88,
    height - 122,
  )
  ctx.fillStyle = '#B57D70'
  ctx.font = '400 17px -apple-system, "PingFang SC", sans-serif'
  ctx.fillText('保存原图可直接导入 miniphone 或 SillyTavern 开聊', 88, height - 88)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  )
  if (!blob) throw new Error('生成 PNG 失败')
  return new Uint8Array(await blob.arrayBuffer())
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

/** 导出 3:4 杂志风 PNG 角色名片（内嵌酒馆 V2 chara 数据，保存原图即可跨平台导入） */
export async function exportCharacterCardPng(
  contact: Contact,
  avatarBlob?: Blob,
): Promise<void> {
  const cardObj = buildTavernV2CardObject(contact)
  const cardJson = JSON.stringify(cardObj)
  const basePng = await renderEditorialCardPngBytes(contact, avatarBlob)
  const embedded = injectCharaChunkIntoPng(basePng, cardJson)
  const copy = new Uint8Array(embedded.byteLength)
  copy.set(embedded)
  triggerDownload(
    new Blob([copy], { type: 'image/png' }),
    `${contact.name}-角色卡.png`,
  )
}

/** 导出标准酒馆 V2 JSON 角色卡 */
export function exportCharacterCardJson(contact: Contact): void {
  const cardObj = buildTavernV2CardObject(contact)
  const json = JSON.stringify(cardObj, null, 2)
  triggerDownload(
    new Blob([json], { type: 'application/json;charset=utf-8' }),
    `${contact.name}-角色卡.json`,
  )
}
