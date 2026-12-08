import { useEffect, useState } from 'react'

import { makeSnippet } from '@/lib/chat/text'
import { searchMessages } from '@/lib/db'

export type MessageSearchResult = {
  conversationId: string
  snippet: string
}

type SearchState = {
  keyword: string
  results: Map<string, MessageSearchResult>
}

const DEBOUNCE_MS = 220
const EMPTY_RESULTS = new Map<string, MessageSearchResult>()

/**
 * 在 IndexedDB 的聊天历史中搜索关键词（带防抖）。
 * 返回 conversationId → 命中片段，每个会话只给最新的一条命中。
 * 结果与关键词绑定，关键词变化后旧结果立即失效，不会闪现过期内容。
 */
export function useMessageSearch(
  keyword: string,
  enabled: boolean,
): Map<string, MessageSearchResult> {
  const needle = keyword.trim()
  const [state, setState] = useState<SearchState>({
    keyword: '',
    results: EMPTY_RESULTS,
  })

  useEffect(() => {
    if (!enabled || !needle) return

    let cancelled = false
    const timer = window.setTimeout(() => {
      searchMessages(needle)
        .then((hits) => {
          if (cancelled) return
          setState({
            keyword: needle,
            results: new Map(
              hits.map((hit) => [
                hit.conversationId,
                {
                  conversationId: hit.conversationId,
                  snippet: makeSnippet(hit.content, needle),
                },
              ]),
            ),
          })
        })
        .catch((error) => {
          console.error('[miniphone-ai] 搜索聊天记录失败', error)
          if (!cancelled) setState({ keyword: needle, results: EMPTY_RESULTS })
        })
    }, DEBOUNCE_MS)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [needle, enabled])

  return enabled && needle && state.keyword === needle
    ? state.results
    : EMPTY_RESULTS
}
