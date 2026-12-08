import type { Conversation } from '@/types/chat'

import { getDb } from './client'

export async function listConversations(): Promise<Conversation[]> {
  const db = await getDb()
  return db.getAll('conversations')
}

export async function getConversation(
  id: string,
): Promise<Conversation | undefined> {
  const db = await getDb()
  return db.get('conversations', id)
}

export async function putConversation(
  conversation: Conversation,
): Promise<void> {
  const db = await getDb()
  await db.put('conversations', conversation)
}

export async function deleteConversation(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('conversations', id)
}
