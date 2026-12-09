/** 时间感知开启时，为最近多少条历史消息附上真实时间戳 */
export const TIME_STAMPED_HISTORY_COUNT = 20

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function dayPeriod(hour: number): string {
  if (hour < 5) return '凌晨'
  if (hour < 8) return '清晨'
  if (hour < 11) return '上午'
  if (hour < 13) return '中午'
  if (hour < 17) return '下午'
  if (hour < 19) return '傍晚'
  if (hour < 23) return '夜晚'
  return '深夜'
}

/** 单条历史消息的紧凑时间标签，例如 [12-09 周三 17:57] */
export function formatMessageTimePrefix(timestamp: number): string {
  const d = new Date(timestamp)
  return `[${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${WEEKDAYS[d.getDay()]} ${pad2(d.getHours())}:${pad2(d.getMinutes())}]`
}

/** 计算与上一条消息之间的自然时间间隔文案 */
export function formatElapsedGap(
  previousTimestamp: number,
  now: number,
): string | null {
  const diffMs = now - previousTimestamp
  if (!Number.isFinite(diffMs) || diffMs < 0) return null
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 2) return '刚刚（不到 2 分钟）'
  if (minutes < 60) return `${minutes} 分钟`
  const hours = Math.floor(minutes / 60)
  const remMinutes = minutes % 60
  if (hours < 24) {
    return remMinutes > 0 ? `${hours} 小时 ${remMinutes} 分钟` : `${hours} 小时`
  }
  const days = Math.floor(hours / 24)
  const remHours = hours % 24
  return remHours > 0 ? `${days} 天 ${remHours} 小时` : `${days} 天`
}

/** 构造追加在最近 20 条历史对话之后的「当前时间」独立上下文消息 */
export function buildCurrentTimeMessage(
  now: number,
  previousTimestamp?: number,
): string {
  const d = new Date(now)
  const fullNow = `${d.getFullYear()}年${pad2(d.getMonth() + 1)}月${pad2(d.getDate())}日 ${WEEKDAYS[d.getDay()]} ${dayPeriod(d.getHours())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  const gap =
    previousTimestamp != null ? formatElapsedGap(previousTimestamp, now) : null
  const gapPart = gap ? `，距离上一条对话间隔 ${gap}` : ''
  return `【当前现实时间】${fullNow}${gapPart}。请自然结合现实昼夜与回复间隔回应，切勿在回复正文中输出任何 [MM-DD …] 时间标签。`
}
