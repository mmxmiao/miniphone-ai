import { create } from 'zustand'

import {
  loadApiConfig,
  persistApiConfig,
  removeApiConfig,
} from '@/lib/api/config'
import type { ApiConfig } from '@/lib/api/types'
import {
  DEFAULT_USER_PROFILE,
  loadUserProfile,
  persistUserProfile,
  type UserProfile,
} from '@/lib/user/profile'

interface SettingsState {
  apiConfig: ApiConfig | null
  userProfile: UserProfile
  /** 是否已从 IndexedDB 读取过配置，避免首屏误判为「未配置」 */
  loaded: boolean
  load: () => Promise<void>
  saveApiConfig: (config: ApiConfig) => Promise<void>
  clearApiConfig: () => Promise<void>
  saveUserProfile: (profile: UserProfile) => Promise<void>
}

let loadPromise: Promise<void> | null = null

export const useSettingsStore = create<SettingsState>((set) => ({
  apiConfig: null,
  userProfile: DEFAULT_USER_PROFILE,
  loaded: false,

  load: () => {
    if (!loadPromise) {
      loadPromise = Promise.all([loadApiConfig(), loadUserProfile()])
        .then(([apiConfig, userProfile]) =>
          set({ apiConfig, userProfile, loaded: true }),
        )
        .catch((error) => {
          console.error('[miniphone-ai] 读取设置失败', error)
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
}))
