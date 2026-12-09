import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function isSameDay(a: number, b: number): boolean {
  return startOfDay(new Date(a)).getTime() === startOfDay(new Date(b)).getTime()
}

/** 聊天页日期分隔条：今天 / 昨天 / 6月3日 / 2025年6月3日 */
export function formatDayLabel(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const diffDays = Math.round(
    (startOfDay(now).getTime() - startOfDay(date).getTime()) /
      (24 * 60 * 60 * 1000),
  )
  if (diffDays === 0) return '今天'
  if (diffDays === 1) return '昨天'
  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString('zh-CN', {
    ...(sameYear ? {} : { year: 'numeric' }),
    month: 'long',
    day: 'numeric',
  })
}

export function formatMessageTime(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const today = startOfDay(now)
  const target = startOfDay(date)
  const diffDays = Math.round(
    (today.getTime() - target.getTime()) / (24 * 60 * 60 * 1000),
  )

  if (diffDays === 0) {
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  }

  if (diffDays === 1) {
    return '昨天'
  }

  if (diffDays > 1 && diffDays < 7) {
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
    return weekdays[date.getDay()]
  }

  return date.toLocaleDateString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
  })
}

/** 小助手会话标题：如「12月9日 21:57 的对话」（跨年时带年份） */
export function formatAssistantSessionTitle(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const yearPrefix =
    date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}年`
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${yearPrefix}${month}月${day}日 ${hh}:${mm} 的对话`
}