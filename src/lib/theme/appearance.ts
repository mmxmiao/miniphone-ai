import { kvGet, kvSet } from '@/lib/db'

export const APPEARANCE_KV_KEY = 'appearanceSettings'

export type ColorScheme = 'system' | 'light' | 'dark'
export type BubblePreset = 'obsidian' | 'champagne' | 'sage' | 'mist' | 'lavender'
export type ChatFontSize = 'sm' | 'md' | 'lg'
export type WallpaperPreset = 'none' | 'warm-paper' | 'blush-mist' | 'twilight-silk' | 'custom'

export type AppearanceSettings = {
  colorScheme: ColorScheme
  bubblePreset: BubblePreset
  fontSize: ChatFontSize
  wallpaperPreset: WallpaperPreset
  customWallpaperImageId?: string
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  colorScheme: 'system',
  bubblePreset: 'obsidian',
  fontSize: 'md',
  wallpaperPreset: 'none',
}

const COLOR_SCHEMES: readonly ColorScheme[] = ['system', 'light', 'dark']
const BUBBLE_PRESETS: readonly BubblePreset[] = [
  'obsidian',
  'champagne',
  'sage',
  'mist',
  'lavender',
]
const FONT_SIZES: readonly ChatFontSize[] = ['sm', 'md', 'lg']
const WALLPAPER_PRESETS: readonly WallpaperPreset[] = [
  'none',
  'warm-paper',
  'blush-mist',
  'twilight-silk',
  'custom',
]

export function normalizeAppearance(raw: unknown): AppearanceSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_APPEARANCE }
  const data = raw as Partial<AppearanceSettings>
  const colorScheme = COLOR_SCHEMES.includes(data.colorScheme as ColorScheme)
    ? (data.colorScheme as ColorScheme)
    : DEFAULT_APPEARANCE.colorScheme
  const bubblePreset = BUBBLE_PRESETS.includes(data.bubblePreset as BubblePreset)
    ? (data.bubblePreset as BubblePreset)
    : DEFAULT_APPEARANCE.bubblePreset
  const fontSize = FONT_SIZES.includes(data.fontSize as ChatFontSize)
    ? (data.fontSize as ChatFontSize)
    : DEFAULT_APPEARANCE.fontSize
  const customWallpaperImageId =
    typeof data.customWallpaperImageId === 'string' &&
    data.customWallpaperImageId.trim()
      ? data.customWallpaperImageId.trim()
      : undefined
  let wallpaperPreset = WALLPAPER_PRESETS.includes(
    data.wallpaperPreset as WallpaperPreset,
  )
    ? (data.wallpaperPreset as WallpaperPreset)
    : DEFAULT_APPEARANCE.wallpaperPreset
  if (wallpaperPreset === 'custom' && !customWallpaperImageId) {
    wallpaperPreset = 'none'
  }
  return {
    colorScheme,
    bubblePreset,
    fontSize,
    wallpaperPreset,
    customWallpaperImageId,
  }
}

export async function loadAppearanceSettings(): Promise<AppearanceSettings> {
  const stored = await kvGet<unknown>(APPEARANCE_KV_KEY)
  return normalizeAppearance(stored)
}

export async function persistAppearanceSettings(
  settings: AppearanceSettings,
): Promise<void> {
  await kvSet(APPEARANCE_KV_KEY, settings)
}

export function applyAppearanceToDocument(settings: AppearanceSettings): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement

  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  const isDark =
    settings.colorScheme === 'dark' ||
    (settings.colorScheme === 'system' && prefersDark)

  root.classList.toggle('dark', isDark)
  root.dataset.bubble = settings.bubblePreset
  root.dataset.fontSize = settings.fontSize
}

export const WALLPAPER_GRADIENTS: Record<
  Exclude<WallpaperPreset, 'none' | 'custom'>,
  { light: string; dark: string }
> = {
  'warm-paper': {
    light:
      'radial-gradient(120% 85% at 18% 8%, #f8f1e7 0%, #fcfaf6 52%, #f5ede2 100%)',
    dark: 'radial-gradient(120% 85% at 18% 8%, #1d1915 0%, #121110 58%, #1a1612 100%)',
  },
  'blush-mist': {
    light:
      'radial-gradient(110% 80% at 85% 12%, #f6e7e6 0%, #fcfafb 48%, #f4ece9 100%)',
    dark: 'radial-gradient(110% 80% at 85% 12%, #24191b 0%, #111012 52%, #1d1618 100%)',
  },
  'twilight-silk': {
    light:
      'radial-gradient(115% 85% at 20% 15%, #e8eef5 0%, #f8f9fc 50%, #efeaf7 100%)',
    dark: 'radial-gradient(115% 85% at 20% 15%, #161d26 0%, #101116 55%, #1a1624 100%)',
  },
}

export function hasActiveWallpaper(
  appearance: AppearanceSettings,
  overrideImageId?: string,
): boolean {
  if (overrideImageId) return true
  if (appearance.wallpaperPreset === 'custom') {
    return Boolean(appearance.customWallpaperImageId)
  }
  return appearance.wallpaperPreset !== 'none'
}

export function describeAppearance(settings: AppearanceSettings): string {
  const schemeMap: Record<ColorScheme, string> = {
    system: '跟随系统',
    light: '纯白浅色',
    dark: '曜石深色',
  }
  const bubbleMap: Record<BubblePreset, string> = {
    obsidian: '曜石',
    champagne: '香槟',
    sage: '浅苔',
    mist: '雾蓝',
    lavender: '微紫',
  }
  const hasWall = settings.wallpaperPreset !== 'none'
  return `${schemeMap[settings.colorScheme]} · ${bubbleMap[settings.bubblePreset]}气泡${hasWall ? ' · 已设壁纸' : ''}`
}
