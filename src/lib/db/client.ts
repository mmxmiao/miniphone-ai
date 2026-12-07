import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

import type { ImageRecord } from './types'

export const DB_NAME = 'miniphone-ai'
export const DB_VERSION = 1

interface MiniphoneDB extends DBSchema {
  images: {
    key: string
    value: ImageRecord
    indexes: {
      'by-createdAt': number
    }
  }
}

let dbPromise: Promise<IDBPDatabase<MiniphoneDB>> | null = null

export function getDb(): Promise<IDBPDatabase<MiniphoneDB>> {
  if (!dbPromise) {
    dbPromise = openDB<MiniphoneDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('images')) {
          const store = db.createObjectStore('images', { keyPath: 'id' })
          store.createIndex('by-createdAt', 'createdAt')
        }
      },
    })
  }
  return dbPromise
}