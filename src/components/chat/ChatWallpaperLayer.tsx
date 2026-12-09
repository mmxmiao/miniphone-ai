import { useEffect, useState } from 'react'

import { getImageObjectUrl, revokeObjectUrl } from '@/lib/db'
import {
  WALLPAPER_GRADIENTS,
  type AppearanceSettings,
} from '@/lib/theme/appearance'

function useWallpaperUrl(imageId: string | undefined) {
  const [url, setUrl] = useState<string | undefined>(undefined)

  useEffect(() => {
    if (!imageId) return
    let active = true
    let created: string | undefined

    getImageObjectUrl(imageId)
      .then((next) => {
        if (!active) {
          if (next) revokeObjectUrl(next)
          return
        }
        created = next
        setUrl(next)
      })
      .catch(() => undefined)

    return () => {
      active = false
      if (created) revokeObjectUrl(created)
    }
  }, [imageId])

  return imageId ? url : undefined
}

export function ChatWallpaperLayer({
  appearance,
  overrideImageId,
}: {
  appearance: AppearanceSettings
  overrideImageId?: string
}) {
  const imageId =
    overrideImageId ??
    (appearance.wallpaperPreset === 'custom'
      ? appearance.customWallpaperImageId
      : undefined)
  const imageUrl = useWallpaperUrl(imageId)

  if (imageId) {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt=""
            className="size-full object-cover"
          />
        ) : null}
        {/* 轻柔阅读遮罩，确保深浅模式下文字与旁白都清晰可读 */}
        <div className="absolute inset-0 bg-background/62 backdrop-blur-[1px] dark:bg-background/72" />
      </div>
    )
  }

  if (
    appearance.wallpaperPreset === 'warm-paper' ||
    appearance.wallpaperPreset === 'blush-mist' ||
    appearance.wallpaperPreset === 'twilight-silk'
  ) {
    const grad = WALLPAPER_GRADIENTS[appearance.wallpaperPreset]
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
        <div
          className="absolute inset-0 dark:hidden"
          style={{ background: grad.light }}
        />
        <div
          className="absolute inset-0 hidden dark:block"
          style={{ background: grad.dark }}
        />
      </div>
    )
  }

  return null
}
