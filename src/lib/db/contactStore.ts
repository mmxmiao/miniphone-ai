import type { Contact } from '@/types/chat'

import { getDb } from './client'

/** 读取所有用户自建角色，按创建时间倒序（最新在前） */
export async function listContacts(): Promise<Contact[]> {
  const db = await getDb()
  const list = await db.getAll('contacts')
  return list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
}

export async function getContact(id: string): Promise<Contact | undefined> {
  const db = await getDb()
  return db.get('contacts', id)
}

export async function putContact(contact: Contact): Promise<void> {
  const db = await getDb()
  await db.put('contacts', contact)
}

export async function deleteContact(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('contacts', id)
}
