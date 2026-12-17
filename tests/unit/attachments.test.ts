import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { importAttachment } from '../../src/main/attachments'
import { dataPaths, type DataPaths } from '../../src/main/paths'

let root: string
let src: string
let paths: DataPaths

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nobu-att-'))
  src = await mkdtemp(join(tmpdir(), 'nobu-src-'))
  paths = dataPaths(root)
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
  await rm(src, { recursive: true, force: true })
})

async function file(name: string, size: number): Promise<string> {
  const p = join(src, name)
  await writeFile(p, Buffer.alloc(size, 97))
  return p
}

describe('importAttachment', () => {
  test('text file over 512 KB is refused', async () => {
    await expect(importAttachment(await file('big.txt', 600 * 1024), 'c1', paths)).rejects.toThrow('big.txt is too large (max 512 KB)')
  })

  test('image over 10 MB is refused', async () => {
    await expect(importAttachment(await file('huge.png', 11 * 1024 * 1024), 'c1', paths)).rejects.toThrow('huge.png is too large (max 10 MB)')
  })

  test('unsupported type is refused', async () => {
    await expect(importAttachment(await file('setup.exe', 10), 'c1', paths)).rejects.toThrow('setup.exe: unsupported file type')
  })

  test('small markdown file becomes a file part with its text', async () => {
    const p = join(src, 'notes.md')
    await writeFile(p, '# Notes')
    expect(await importAttachment(p, 'c1', paths)).toEqual({ type: 'file', name: 'notes.md', mediaType: 'text/markdown', text: '# Notes' })
  })

  test('image is copied into the chat attachments folder', async () => {
    const part = await importAttachment(await file('cat.PNG', 100), 'c1', paths)
    expect(part.type).toBe('image')
    if (part.type !== 'image') return
    expect(part.mediaType).toBe('image/png')
    expect(part.path.startsWith(paths.attachmentsDir('c1'))).toBe(true)
    expect((await readFile(part.path)).length).toBe(100)
  })
})
