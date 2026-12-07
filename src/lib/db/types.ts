export interface ImageRecord {
  id: string
  blob: Blob
  mimeType: string
  name?: string
  createdAt: number
  updatedAt: number
}