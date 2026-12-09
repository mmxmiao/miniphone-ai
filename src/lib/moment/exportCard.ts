import { getImageObjectUrl, revokeObjectUrl } from '@/lib/db'
import { formatMomentClock } from '@/lib/moment/generate'
import type { AvatarPalette, CharacterMoment, Contact } from '@/types/chat'

const CARD_W = 1080
const CARD_H = 1440

const PALETTE_COLORS: Record<AvatarPalette, { bg: string; fg: string }> = {
  sand: { bg: '#E2DBD2', fg: '#5D5247' },
  peach: { bg: '#EAD1CD', fg: '#6E4944' },
  sage: { bg: '#D5E1D7', fg: '#415746' },
  mist: { bg: '#D8DFE6', fg: '#445363' },
  lavender: { bg: '#DDD8EA', fg: '#504668' },
}

const MONTHS_EN = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'
const SERIF_STACK =
  'Georgia, "Songti SC", "Noto Serif SC", "STSong", serif'

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n')
  const lines: string[] = []

  for (const para of paragraphs) {
    const trimmed = para.trim()
    if (!trimmed) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('')
      continue
    }
    let current = ''
    for (const ch of Array.from(trimmed)) {
      const next = current + ch
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current)
        current = ch
        if (lines.length >= maxLines) break
      } else {
        current = next
      }
    }
    if (current && lines.length < maxLines) lines.push(current)
    if (lines.length >= maxLines) break
  }

  if (lines.length > maxLines) {
    return lines.slice(0, maxLines)
  }
  return lines
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/**
 * 将「此刻切片」渲染为 1080x1440（3:4 黄金比例）的高清杂志感 PNG 并触发本地保存。
 */
export async function exportMomentCardPng(input: {
  contact: Contact
  moment: CharacterMoment
  dark: boolean
}): Promise<boolean> {
  const { contact, moment, dark } = input

  const canvas = document.createElement('canvas')
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return false

  // 配色体系：纯白杂志纸感 / 曜石深邃夜色
  const bgBase = dark ? '#0F0F12' : '#FAF8F5'
  const cardSurface = dark ? '#16161A' : '#FFFFFF'
  const hairline = dark ? 'rgba(255,255,255,0.09)' : 'rgba(20,20,22,0.08)'
  const textMain = dark ? '#F4F4F6' : '#161618'
  const textSub = dark ? '#9898A0' : '#7E7E85'
  const champagne = dark ? '#DFB8B4' : '#9C6666'
  const champagneBg = dark ? 'rgba(42,31,33,0.92)' : '#F8F0EE'
  const champagneBorder = dark
    ? 'rgba(223,184,180,0.28)'
    : 'rgba(181,125,112,0.28)'
  const pillBg = dark ? '#202026' : '#F3F2F0'

  // 1. 画布底色 + 双重香槟柔光
  ctx.fillStyle = bgBase
  ctx.fillRect(0, 0, CARD_W, CARD_H)

  const glowTop = ctx.createRadialGradient(840, 180, 40, 840, 180, 620)
  glowTop.addColorStop(
    0,
    dark ? 'rgba(181,125,112,0.18)' : 'rgba(231,198,192,0.42)',
  )
  glowTop.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glowTop
  ctx.fillRect(0, 0, CARD_W, CARD_H)

  const glowBottom = ctx.createRadialGradient(220, 1280, 30, 220, 1280, 520)
  glowBottom.addColorStop(
    0,
    dark ? 'rgba(111,83,80,0.14)' : 'rgba(241,226,216,0.48)',
  )
  glowBottom.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glowBottom
  ctx.fillRect(0, 0, CARD_W, CARD_H)

  // 2. 内嵌杂志主卡片
  const padX = 76
  const padY = 82
  const boxW = CARD_W - padX * 2
  const boxH = CARD_H - padY * 2

  ctx.save()
  ctx.shadowColor = dark ? 'rgba(0,0,0,0.48)' : 'rgba(24,20,18,0.07)'
  ctx.shadowBlur = 48
  ctx.shadowOffsetY = 20
  roundedRect(ctx, padX, padY, boxW, boxH, 48)
  ctx.fillStyle = cardSurface
  ctx.fill()
  ctx.restore()

  roundedRect(ctx, padX, padY, boxW, boxH, 48)
  ctx.strokeStyle = hairline
  ctx.lineWidth = 2
  ctx.stroke()

  const innerX = padX + 68
  const innerW = boxW - 136

  // 3. 杂志报头（日期 + 时刻）
  const dt = new Date(moment.generatedAt)
  const dateTag = `MOMENT · ${MONTHS_EN[dt.getMonth()]} ${String(dt.getDate()).padStart(2, '0')}`
  const clockTag = formatMomentClock(moment.generatedAt)

  ctx.font = `600 22px ${FONT_STACK}`
  ctx.fillStyle = champagne
  ctx.textBaseline = 'middle'
  ctx.fillText(dateTag, innerX, padY + 74)

  ctx.font = `500 23px ${FONT_STACK}`
  ctx.fillStyle = textSub
  const clockW = ctx.measureText(clockTag).width
  ctx.fillText(clockTag, innerX + innerW - clockW, padY + 74)

  ctx.strokeStyle = hairline
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(innerX, padY + 114)
  ctx.lineTo(innerX + innerW, padY + 114)
  ctx.stroke()

  // 4. 角色头像 + 名字 + 地点胶囊
  const avatarCenterX = innerX + 52
  const avatarCenterY = padY + 196
  const avatarR = 52

  // 香槟状态外环
  ctx.beginPath()
  ctx.arc(avatarCenterX, avatarCenterY, avatarR + 7, 0, Math.PI * 2)
  ctx.strokeStyle = champagne
  ctx.lineWidth = 3
  ctx.stroke()

  let avatarObjUrl: string | undefined
  let avatarImg: HTMLImageElement | null = null
  if (contact.avatarImageId) {
    avatarObjUrl = await getImageObjectUrl(contact.avatarImageId).catch(
      () => undefined,
    )
    if (avatarObjUrl) {
      avatarImg = await loadImageElement(avatarObjUrl)
    }
  } else if (contact.avatarUrl) {
    avatarImg = await loadImageElement(contact.avatarUrl)
  }

  ctx.save()
  ctx.beginPath()
  ctx.arc(avatarCenterX, avatarCenterY, avatarR, 0, Math.PI * 2)
  ctx.clip()
  if (avatarImg) {
    const ratio = Math.max(
      (avatarR * 2) / avatarImg.width,
      (avatarR * 2) / avatarImg.height,
    )
    const drawW = avatarImg.width * ratio
    const drawH = avatarImg.height * ratio
    ctx.drawImage(
      avatarImg,
      avatarCenterX - drawW / 2,
      avatarCenterY - drawH / 2,
      drawW,
      drawH,
    )
  } else {
    const pal = PALETTE_COLORS[contact.palette] ?? PALETTE_COLORS.sand
    ctx.fillStyle = pal.bg
    ctx.fillRect(
      avatarCenterX - avatarR,
      avatarCenterY - avatarR,
      avatarR * 2,
      avatarR * 2,
    )
    ctx.fillStyle = pal.fg
    ctx.font = `600 42px ${FONT_STACK}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(contact.name.slice(0, 1), avatarCenterX, avatarCenterY + 2)
    ctx.textAlign = 'left'
  }
  ctx.restore()
  if (avatarObjUrl) revokeObjectUrl(avatarObjUrl)

  const nameX = innerX + 132
  ctx.fillStyle = textMain
  ctx.font = `700 40px ${FONT_STACK}`
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(contact.name, nameX, padY + 190)

  ctx.fillStyle = textSub
  ctx.font = `400 25px ${FONT_STACK}`
  ctx.fillText(contact.subtitle.slice(0, 26), nameX, padY + 230)

  // 地点胶囊
  const locY = padY + 286
  ctx.font = `500 25px ${FONT_STACK}`
  const locText = `✦  ${moment.location}`
  const locTextW = ctx.measureText(locText).width
  const locPillW = Math.min(innerW, locTextW + 52)
  roundedRect(ctx, innerX, locY, locPillW, 54, 27)
  ctx.fillStyle = pillBg
  ctx.fill()
  ctx.fillStyle = textMain
  ctx.textBaseline = 'middle'
  ctx.fillText(locText, innerX + 26, locY + 27)

  // 5. 电影感装饰引号 + 微镜头正文
  const sceneTop = locY + 114
  ctx.font = `400 84px ${SERIF_STACK}`
  ctx.fillStyle = dark ? 'rgba(223,184,180,0.28)' : 'rgba(181,125,112,0.32)'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('“', innerX - 8, sceneTop + 14)

  ctx.font = `400 35px ${FONT_STACK}`
  ctx.fillStyle = textMain
  const sceneLines = wrapText(ctx, moment.scene, innerW, 9)
  const lineHeight = 64
  sceneLines.forEach((line, i) => {
    ctx.fillText(line, innerX, sceneTop + 62 + i * lineHeight)
  })

  // 6. 香槟私密心声卡片（固定在下半区，构图极稳）
  const thoughtBoxH = 224
  const thoughtY = padY + boxH - 130 - thoughtBoxH
  roundedRect(ctx, innerX, thoughtY, innerW, thoughtBoxH, 32)
  ctx.fillStyle = champagneBg
  ctx.fill()
  ctx.strokeStyle = champagneBorder
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.font = `600 23px ${FONT_STACK}`
  ctx.fillStyle = champagne
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('✦  未说出口的心声', innerX + 38, thoughtY + 56)

  ctx.font = `italic 400 33px ${SERIF_STACK}`
  ctx.fillStyle = champagne
  const thoughtLines = wrapText(
    ctx,
    `「${moment.innerThought}」`,
    innerW - 76,
    3,
  )
  thoughtLines.forEach((line, i) => {
    ctx.fillText(line, innerX + 38, thoughtY + 116 + i * 48)
  })

  // 7. 极克制底部品牌角标
  const footerY = padY + boxH - 64
  ctx.strokeStyle = hairline
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(innerX, footerY - 34)
  ctx.lineTo(innerX + innerW, footerY - 34)
  ctx.stroke()

  ctx.font = `500 21px ${FONT_STACK}`
  ctx.fillStyle = textSub
  ctx.textBaseline = 'middle'
  ctx.fillText('miniphone · 此刻切片', innerX, footerY + 2)

  const mark = 'SCENE CARD'
  const markW = ctx.measureText(mark).width
  ctx.fillStyle = champagne
  ctx.fillText(mark, innerX + innerW - markW, footerY + 2)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 0.96),
  )
  if (!blob) return false

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `miniphone-${contact.name}-moment.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return true
}
