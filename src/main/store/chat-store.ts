import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { Chat, ChatSummary } from '@shared/types'
import type { DataPaths } from '../paths'
import { readJson, writeJsonAtomic } from './json-file'

const SAFE_ID = /^[A-Za-z0-9_-]+$/

function summarize(chat: Chat): ChatSummary {
  return { id: chat.id, title: chat.title, updatedAt: chat.updatedAt, pinned: chat.pinned, mode: chat.mode }
}

function assertSafeId(id: string): void {
  if (!SAFE_ID.test(id)) throw new Error(`Invalid chat id: ${id}`)
}

export class ChatStore {
  /** Per-chat queue so read-modify-write updates never overwrite each other. */
  private readonly locks = new Map<string, Promise<unknown>>()

  constructor(
    private readonly paths: DataPaths,
    private readonly log: (msg: string) => void = () => {}
  ) {}

  /** Loads the latest copy of a chat, applies `fn`, saves it. Serialized per chat id. */
  async mutate(id: string, fn: (chat: Chat) => void): Promise<Chat> {
    const prev = this.locks.get(id) ?? Promise.resolve()
    const next = prev.catch(() => {}).then(async () => {
      const chat = await this.get(id)
      if (!chat) throw new Error(`Chat ${id} not found`)
      fn(chat)
      await this.save(chat)
      return chat
    })
    this.locks.set(id, next)
    try {
      return await next
    } finally {
      if (this.locks.get(id) === next) this.locks.delete(id)
    }
  }

  /** Every readable chat, newest first. Unreadable files are logged and skipped. */
  private async all(): Promise<Chat[]> {
    let files: string[]
    try {
      files = await readdir(this.paths.chatsDir)
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw err
    }
    const chats: Chat[] = []
    for (const file of files) {
      if (!file.endsWith('.json')) continue
      try {
        const chat = await readJson<Chat>(join(this.paths.chatsDir, file))
        if (chat) chats.push(chat)
      } catch (err) {
        this.log(`Skipping unreadable chat file ${file}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    return chats.sort((a, b) => b.updatedAt - a.updatedAt)
  }

  async list(): Promise<ChatSummary[]> {
    return (await this.all()).map(summarize)
  }

  async get(id: string): Promise<Chat | null> {
    assertSafeId(id)
    return readJson<Chat>(this.paths.chatFile(id))
  }

  async save(chat: Chat): Promise<void> {
    assertSafeId(chat.id)
    await writeJsonAtomic(this.paths.chatFile(chat.id), chat)
  }

  async delete(id: string): Promise<void> {
    assertSafeId(id)
    await rm(this.paths.chatFile(id), { force: true })
    await rm(this.paths.attachmentsDir(id), { recursive: true, force: true })
  }

  async search(q: string): Promise<ChatSummary[]> {
    const needle = q.trim().toLowerCase()
    if (!needle) return this.list()
    return (await this.all())
      .filter(
        (c) =>
          c.title.toLowerCase().includes(needle) ||
          c.messages.some((m) => m.parts.some((p) => p.type === 'text' && p.text.toLowerCase().includes(needle)))
      )
      .map(summarize)
  }

  /** After a crash or quit mid-reply, turn leftover `streaming` messages into `stopped`. */
  async recoverInterrupted(): Promise<number> {
    let count = 0
    for (const chat of await this.all()) {
      let changed = false
      for (const m of chat.messages) {
        if (m.status === 'streaming') {
          m.status = 'stopped'
          changed = true
          count++
        }
      }
      if (changed) await this.save(chat)
    }
    return count
  }
}
