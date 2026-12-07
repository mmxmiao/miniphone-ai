# miniphone-ai

轻量 Web 端 AI 聊天前端。

## 技术栈

| 层级 | 选型 |
|------|------|
| 前端 | React 19 + TypeScript + Vite 8 |
| 本地存储 | IndexedDB（`idb`），图片以 **Blob** 存入 `images` 表 |

## 开发

```bash
npm install
npm run dev
```

## 图片存储（IndexedDB）

模块路径：`src/lib/db/`。

```ts
import {
  saveImageBlob,
  getImageObjectUrl,
  revokeObjectUrl,
  listImages,
  deleteImage,
} from './lib/db'
```

```ts
// 保存（例如来自 input[type=file] 或 fetch）
const file: File = ...
const record = await saveImageBlob(file, { name: file.name })

// 展示
const url = await getImageObjectUrl(record.id)
// <img src={url} /> 用完后：
revokeObjectUrl(url)

// 列表 / 删除
const all = await listImages()
await deleteImage(record.id)
```

数据库名：`miniphone-ai`，版本 `1`，对象仓库 `images`（主键 `id`，索引 `by-createdAt`）。

后续会话、消息等可在此库中增加新 object store，并在 `client.ts` 的 `upgrade` 里做版本迁移。