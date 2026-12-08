import { createId } from '@/lib/id'

import { getDb } from './client'
import type { ImageRecord } from './types'

export type SaveImageOptions = {
  id?: string
  name?: string
}

function newImageId(): string {
  return createId()
}

export async function saveImageBlob(
  blob: Blob,
  options?: SaveImageOptions,
): Promise<ImageRecord> {
  const id = options?.id ?? newImageId()
  const now = Date.now()
  const record: ImageRecord = {
    id,
    blob,
    mimeType: blob.type || 'application/octet-stream',
    name: options?.name,
    createdAt: now,
    updatedAt: now,
  }
  const db = await getDb()
  await db.put('images', record)
  return record
}

export async function getImageRecord(
  id: string,
): Promise<ImageRecord | undefined> {
  const db = await getDb()
  return db.get('images', id)
}

export async function getImageBlob(id: string): Promise<Blob | undefined> {
  const record = await getImageRecord(id)
  return record?.blob
}

export function blobToObjectUrl(blob: Blob): string {
  return URL.createObjectURL(blob)
}

export async function getImageObjectUrl(
  id: string,
): Promise<string | undefined> {
  const blob = await getImageBlob(id)
  return blob ? blobToObjectUrl(blob) : undefined
}

export function revokeObjectUrl(url: string): void {
  URL.revokeObjectURL(url)
}

export async function deleteImage(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('images', id)
}

/** 按创建时间升序 */
export async function listImages(): Promise<ImageRecord[]> {
  const db = await getDb()
  return db.getAllFromIndex('images', 'by-createdAt')
}

export async function clearImages(): Promise<void> {
  const db = await getDb()
  await db.clear('images')
}