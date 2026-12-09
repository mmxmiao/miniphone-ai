import { kvGet, kvSet } from '@/lib/db'
import type { AvatarPalette, Contact } from '@/types/chat'

export const USER_PROFILE_KV_KEY = 'userProfile'

export type UserProfile = {
  name: string
  palette: AvatarPalette
  avatarImageId?: string
  /** 全局「我的人设」，会自动注入所有角色对话上下文 */
  persona?: string
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  name: '我',
  palette: 'sand',
}

const PALETTES: readonly AvatarPalette[] = [
  'peach',
  'sand',
  'sage',
  'mist',
  'lavender',
]

function isAvatarPalette(value: unknown): value is AvatarPalette {
  return typeof value === 'string' && PALETTES.includes(value as AvatarPalette)
}

export function normalizeUserProfile(raw: unknown): UserProfile {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_USER_PROFILE }
  const data = raw as Partial<UserProfile>
  const name =
    typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : DEFAULT_USER_PROFILE.name
  const palette = isAvatarPalette(data.palette)
    ? data.palette
    : DEFAULT_USER_PROFILE.palette
  const avatarImageId =
    typeof data.avatarImageId === 'string' && data.avatarImageId.trim()
      ? data.avatarImageId.trim()
      : undefined
  const persona =
    typeof data.persona === 'string' && data.persona.trim()
      ? data.persona.trim().slice(0, 2000)
      : undefined
  return { name, palette, avatarImageId, persona }
}

export async function loadUserProfile(): Promise<UserProfile> {
  const stored = await kvGet<unknown>(USER_PROFILE_KV_KEY)
  return normalizeUserProfile(stored)
}

export async function persistUserProfile(profile: UserProfile): Promise<void> {
  await kvSet(USER_PROFILE_KV_KEY, profile)
}

export function userProfileAsContact(profile: UserProfile): Contact {
  return {
    id: 'user-self',
    name: profile.name,
    subtitle: '',
    bio: '',
    palette: profile.palette,
    avatarImageId: profile.avatarImageId,
  }
}