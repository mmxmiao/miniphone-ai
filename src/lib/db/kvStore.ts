import { getDb } from './client'

/** 轻量键值存储：放设置类数据（API 配置等），消息不放这里 */
export async function kvGet<T>(key: string): Promise<T | undefined> {
  const db = await getDb()
  const record = await db.get('kv', key)
  return record?.value as T | undefined
}

export async function kvSet<T>(key: string, value: T): Promise<void> {
  const db = await getDb()
  await db.put('kv', { key, value })
}

export async function kvDelete(key: string): Promise<void> {
  const db = await getDb()
  await db.delete('kv', key)
}
