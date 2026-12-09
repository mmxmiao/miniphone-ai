import { create } from 'zustand'

import {
  loadApiConfig,
  persistApiConfig,
  removeApiConfig,
} from '@/lib/api/config'
import type { ApiConfig } from '@/lib/api/types'
import {
  DEFAULT_CHAT_PREFERENCES,
  loadChatPreferences,
  persistChatPreferences,
  type ChatPreferences,
} from '@/lib/chat/preferences'
import {
  applyAppearanceToDocument,
  DEFAULT_APPEARANCE,
  loadAppearanceSettings,
  persistAppearanceSettings,
  type AppearanceSettings,
} from '@/lib/theme/appearance'
import {
  DEFAULT_USER_PROFILE,
  loadUserProfile,
  persistUserProfile,
  type UserProfile,
} from '@/lib/user/profile'

interface SettingsState {
  apiConfig: ApiConfig | null
  userProfile: UserProfile
  appearance: AppearanceSettings
  chatPreferences: ChatPreferences
  /** 是否已从 IndexedDB 读取过配置，避免首屏误判为「未配置」 */
  loaded: boolean
  load: () => Promise<void>
  saveApiConfig: (config: ApiConfig) => Promise<void>
  clearApiConfig: () => Promise<void>
  saveUserProfile: (profile: UserProfile) => Promise<void>
  saveAppearance: (appearance: AppearanceSettings) => Promise<void>
  saveChatPreferences: (prefs: ChatPreferences) => Promise<void>
}

let loadPromise: Promise<void> | null = null

export const useSettingsStore = create<SettingsState>((set) => ({
  apiConfig: null,
  userProfile: DEFAULT_USER_PROFILE,
  appearance: DEFAULT_APPEARANCE,
  chatPreferences: DEFAULT_CHAT_PREFERENCES,
  loaded: false,

  load: () => {
    if (!loadPromise) {
      loadPromise = Promise.all([
        loadApiConfig(),
        loadUserProfile(),
        loadAppearanceSettings(),
        loadChatPreferences(),
      ])
        .then(([apiConfig, userProfile, appearance, chatPreferences]) => {
          applyAppearanceToDocument(appearance)
          set({ apiConfig, userProfile, appearance, chatPreferences, loaded: true })
        })
        .catch((error) => {
          console.error('[miniphone-ai] 读取设置失败', error)
          applyAppearanceToDocument(DEFAULT_APPEARANCE)
          set({ loaded: true })
        })
    }
    return loadPromise
  },

  saveApiConfig: async (config) => {
    await persistApiConfig(config)
    set({ apiConfig: config, loaded: true })
  },

  clearApiConfig: async () => {
    await removeApiConfig()
    set({ apiConfig: null })
  },

  saveUserProfile: async (profile) => {
    await persistUserProfile(profile)
    set({ userProfile: profile, loaded: true })
  },

  saveAppearance: async (appearance) => {
    applyAppearanceToDocument(appearance)
    set({ appearance, loaded: true })
    await persistAppearanceSettings(appearance)
  },

  saveChatPreferences: async (chatPreferences) => {
    set({ chatPreferences, loaded: true })
    await persistChatPreferences(chatPreferences)
  },
}))
