import { create } from 'zustand'

import {
  loadApiConfig,
  persistApiConfig,
  removeApiConfig,
} from '@/lib/api/config'
import type { ApiConfig } from '@/lib/api/types'

interface SettingsState {
  apiConfig: ApiConfig | null
  /** 是否已从 IndexedDB 读取过配置，避免首屏误判为「未配置」 */
  loaded: boolean
  load: () => Promise<void>
  saveApiConfig: (config: ApiConfig) => Promise<void>
  clearApiConfig: () => Promise<void>
}

let loadPromise: Promise<void> | null = null

export const useSettingsStore = create<SettingsState>((set) => ({
  apiConfig: null,
  loaded: false,

  load: () => {
    if (!loadPromise) {
      loadPromise = loadApiConfig()
        .then((apiConfig) => set({ apiConfig, loaded: true }))
        .catch((error) => {
          console.error('[miniphone-ai] 读取 API 配置失败', error)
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
}))
