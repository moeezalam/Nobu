import { copyFile, mkdir, readFile, stat } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { nanoid } from 'nanoid'
import type { Part } from '@shared/types'
import type { DataPaths } from './paths'

export class AttachmentError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AttachmentError'
  }
}

const IMAGE_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
}

const TEXT_TYPES: Record<string, string> = {
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.csv': 'text/csv',
  '.html': 'text/html',
  '.css': 'text/css',
  '.xml': 'application/xml'
}
const TEXT_EXTENSIONS = new Set([
  ...Object.keys(TEXT_TYPES),
  ...['.txt', '.ts', '.tsx', '.js', '.py', '.c', '.cpp', '.h', '.java', '.go', '.rs', '.yaml', '.yml', '.toml', '.ini', '.log', '.sql', '.sh', '.ps1']
])

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_TEXT_BYTES = 512 * 1024

/** Validates a picked file and turns it into a message part; images are copied into the data folder. */
export async function importAttachment(src: string, chatId: string, paths: DataPaths): Promise<Part> {
  const name = basename(src)
  const ext = extname(name).toLowerCase()
  const { size } = await stat(src)

  const imageType = IMAGE_TYPES[ext]
  if (imageType) {
    if (size > MAX_IMAGE_BYTES) throw new AttachmentError(`${name} is too large (max 10 MB)`)
    const dir = paths.attachmentsDir(chatId)
    await mkdir(dir, { recursive: true })
    const dest = join(dir, `${nanoid(10)}${ext}`)
    await copyFile(src, dest)
    return { type: 'image', mediaType: imageType, path: dest }
  }

  if (TEXT_EXTENSIONS.has(ext)) {
    if (size > MAX_TEXT_BYTES) throw new AttachmentError(`${name} is too large (max 512 KB)`)
    return { type: 'file', name, mediaType: TEXT_TYPES[ext] ?? 'text/plain', text: await readFile(src, 'utf8') }
  }

  throw new AttachmentError(`${name}: unsupported file type`)
}
