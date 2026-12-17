import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type { Chat } from '@shared/types'
import { dataPaths } from '../../src/main/paths'
import { ChatStore } from '../../src/main/store/chat-store'

function chat(id: string, updatedAt: number, extra: Partial<Chat> = {}): Chat {
  return {
    id,
    title: `Chat ${id}`,
    createdAt: updatedAt,
    updatedAt,
    mode: 'chat',
    pinned: false,
    modelRef: null,
    instructions: '',
    reasoning: false,
    messages: [],
    activeLeafId: null,
    ...extra
  }
}

let root: string
let paths: ReturnType<typeof dataPaths>
let logs: string[]
let store: ChatStore

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nobu-chats-'))
  paths = dataPaths(root)
  logs = []
  store = new ChatStore(paths, (m) => logs.push(m))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('ChatStore', () => {
  test('list returns newest first and carries pinned', async () => {
    await store.save(chat('old', 1, { pinned: true }))
    await store.save(chat('new', 2))
    const list = await store.list()
    expect(list.map((c) => c.id)).toEqual(['new', 'old'])
    expect(list[1]!.pinned).toBe(true)
  })

  test('get of an unknown id is null', async () => {
    expect(await store.get('nope')).toBeNull()
  })

  test('delete removes the chat', async () => {
    await store.save(chat('a', 1))
    await store.save(chat('b', 2))
    await store.delete('a')
    expect((await store.list()).map((c) => c.id)).toEqual(['b'])
    expect(await store.get('a')).toBeNull()
  })

  test('search matches message text case-insensitively', async () => {
    await store.save(
      chat('fruit', 1, {
        messages: [{ id: 'm1', role: 'user', parentId: null, createdAt: 1, parts: [{ type: 'text', text: 'I like Banana bread' }] }]
      })
    )
    await store.save(chat('other', 2))
    expect((await store.search('banana')).map((c) => c.id)).toEqual(['fruit'])
  })

  test('a corrupt chat file is skipped and logged', async () => {
    await store.save(chat('good', 1))
    await writeFile(join(paths.chatsDir, 'bad.json'), '{ not json')
    expect((await store.list()).map((c) => c.id)).toEqual(['good'])
    expect(logs.some((l) => l.includes('bad.json'))).toBe(true)
  })

  test('save leaves no temp files behind', async () => {
    await store.save(chat('a', 1))
    const files = await readdir(paths.chatsDir)
    expect(files.filter((f) => f.includes('.tmp-'))).toEqual([])
  })

  test('concurrent mutate calls on one chat both apply', async () => {
    await store.save(chat('m', 1))
    await Promise.all([
      store.mutate('m', (c) => {
        c.title = 'Renamed'
      }),
      store.mutate('m', (c) => {
        c.pinned = true
      })
    ])
    expect(await store.get('m')).toMatchObject({ title: 'Renamed', pinned: true })
  })

  test('mutate of a missing chat rejects', async () => {
    await expect(store.mutate('ghost', () => {})).rejects.toThrow(/not found/)
  })

  test('recoverInterrupted marks streaming replies as stopped and keeps their text', async () => {
    await store.save(
      chat('c', 1, {
        messages: [
          { id: 'u', role: 'user', parentId: null, createdAt: 1, parts: [{ type: 'text', text: 'hi' }] },
          { id: 'a', role: 'assistant', parentId: 'u', createdAt: 2, status: 'streaming', parts: [{ type: 'text', text: 'Hel' }] }
        ]
      })
    )
    expect(await store.recoverInterrupted()).toBe(1)
    const saved = await store.get('c')
    expect(saved!.messages[1]!.status).toBe('stopped')
    expect(saved!.messages[1]!.parts).toEqual([{ type: 'text', text: 'Hel' }])
  })
})
