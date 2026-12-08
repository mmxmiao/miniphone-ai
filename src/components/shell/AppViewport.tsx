import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react'

import { cn } from '@/lib/utils'

type ViewportSyncListener = () => void

type AppViewportContextValue = {
  trackViewport: (durationMs?: number) => void
  syncViewport: () => void
  subscribeSync: (listener: ViewportSyncListener) => () => void
}

const AppViewportContext = createContext<AppViewportContextValue | null>(null)

export function useAppViewport() {
  return useContext(AppViewportContext)
}

type AppViewportProps = {
  children: ReactNode
  className?: string
}

export function AppViewport({ children, className }: AppViewportProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const trackRafRef = useRef<number>(0)
  const listenersRef = useRef<Set<ViewportSyncListener>>(new Set())

  const notifyListeners = useCallback(() => {
    listenersRef.current.forEach((fn) => fn())
  }, [])

  const syncViewport = useCallback(() => {
    const root = rootRef.current
    if (!root) return

    const vv = window.visualViewport
    if (!vv) {
      root.style.setProperty('--vv-h', `${window.innerHeight}px`)
      root.style.setProperty('--vv-top', '0px')
      root.style.setProperty(
        '--composer-pad-bottom',
        'max(0.75rem, var(--safe-bottom))',
      )
      notifyListeners()
      return
    }

    const top = Math.max(0, vv.offsetTop)
    const h = vv.height
    const keyboardOpen = top > 0 || window.innerHeight - h > 120

    root.style.setProperty('--vv-h', `${h}px`)
    root.style.setProperty('--vv-top', `${top}px`)
    root.style.setProperty(
      '--composer-pad-bottom',
      keyboardOpen ? '0.625rem' : 'max(0.75rem, var(--safe-bottom))',
    )

    notifyListeners()
  }, [notifyListeners])

  const trackViewport = useCallback(
    (durationMs = 360) => {
      cancelAnimationFrame(trackRafRef.current)
      const start = performance.now()

      const tick = () => {
        const vv = window.visualViewport
        if (vv && vv.offsetTop > 0 && window.scrollY !== 0) {
          window.scrollTo(0, 0)
        }
        syncViewport()
        if (performance.now() - start < durationMs) {
          trackRafRef.current = requestAnimationFrame(tick)
        }
      }

      trackRafRef.current = requestAnimationFrame(tick)
    },
    [syncViewport],
  )

  const subscribeSync = useCallback((listener: ViewportSyncListener) => {
    listenersRef.current.add(listener)
    return () => {
      listenersRef.current.delete(listener)
    }
  }, [])

  useEffect(() => {
    const vv = window.visualViewport

    const onViewportChange = () => {
      if (vv && vv.offsetTop > 0 && window.scrollY !== 0) {
        window.scrollTo(0, 0)
      }
      syncViewport()
    }

    syncViewport()
    if (vv) {
      vv.addEventListener('resize', onViewportChange)
      vv.addEventListener('scroll', onViewportChange)
    }
    window.addEventListener('resize', onViewportChange)

    return () => {
      cancelAnimationFrame(trackRafRef.current)
      if (vv) {
        vv.removeEventListener('resize', onViewportChange)
        vv.removeEventListener('scroll', onViewportChange)
      }
      window.removeEventListener('resize', onViewportChange)
    }
  }, [syncViewport])

  const ctxValue = useMemo<AppViewportContextValue>(
    () => ({ trackViewport, syncViewport, subscribeSync }),
    [trackViewport, syncViewport, subscribeSync],
  )

  return (
    <AppViewportContext.Provider value={ctxValue}>
      <div
        ref={rootRef}
        className={cn(
          'app-viewport flex flex-col bg-background text-foreground',
          className,
        )}
      >
        {children}
      </div>
    </AppViewportContext.Provider>
  )
}
