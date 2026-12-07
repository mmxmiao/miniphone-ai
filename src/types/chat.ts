export type MessageRole = 'user' | 'assistant' | 'system'
export type MessageStatus = 'sending' | 'streaming' | 'done' | 'error'

export type AvatarPalette =
  | 'peach'
  | 'sage'
  | 'sand'
  | 'mist'
  | 'lavender'

export interface Contact {
  id: string
  name: string
  age?: number
  subtitle: string
  bio: string
  palette: AvatarPalette
  avatarUrl?: string
  online?: boolean
  isNewMatch?: boolean
  avatarImageId?: string
}

export interface Conversation {
  id: string
  contactId: string
  lastMessage: string
  updatedAt: number
  unread: number
}

export interface ChatMessage {
  id: string
  conversationId: string
  role: MessageRole
  content: string
  imageId?: string
  createdAt: number
  status: MessageStatus
}