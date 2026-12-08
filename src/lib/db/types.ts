export interface ImageRecord {
  id: string
  blob: Blob
  mimeType: string
  name?: string
  createdAt: number
  updatedAt: number
}

export interface KvRecord {
  key: string
  value: unknown
}

export interface MessageSearchHit {
  conversationId: string
  messageId: string
  content: string
  createdAt: number
}
