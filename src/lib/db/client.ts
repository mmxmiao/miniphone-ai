import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

import type { ChatMessage, Contact, Conversation } from '@/types/chat'

import type { ImageRecord, KvRecord } from './types'

export const DB_NAME = 'miniphone-ai'
export const DB_VERSION = 3

interface MiniphoneDB extends DBSchema {
  images: {
    key: string
    value: ImageRecord
    indexes: { 'by-createdAt': number }
  }
  messages: {
    key: string
    value: ChatMessage
    indexes: {
      /** 按会话 + 时间范围分页查询 */
      'by-conversation': [string, number]
    }
  }
  conversations: {
    key: string
    value: Conversation
    indexes: { 'by-updatedAt': number }
  }
  contacts: {
    key: string
    value: Contact
    indexes: { 'by-createdAt': number }
  }
  kv: {
    key: string
    value: KvRecord
  }
}

export type MiniphoneDatabase = IDBPDatabase<MiniphoneDB>

let dbPromise: Promise<MiniphoneDatabase> | null = null

export function getDb(): Promise<MiniphoneDatabase> {
  if (!dbPromise) {
    dbPromise = openDB<MiniphoneDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const images = db.createObjectStore('images', { keyPath: 'id' })
          images.createIndex('by-createdAt', 'createdAt')
        }
        if (oldVersion < 2) {
          const messages = db.createObjectStore('messages', { keyPath: 'id' })
          messages.createIndex('by-conversation', ['conversationId', 'createdAt'])

          const conversations = db.createObjectStore('conversations', {
            keyPath: 'id',
          })
          conversations.createIndex('by-updatedAt', 'updatedAt')

          db.createObjectStore('kv', { keyPath: 'key' })
        }
        if (oldVersion < 3) {
          const contacts = db.createObjectStore('contacts', { keyPath: 'id' })
          contacts.createIndex('by-createdAt', 'createdAt')
        }
      },
    }).catch((error) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}
