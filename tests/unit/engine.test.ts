import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { LanguageModel } from 'ai'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type { Chat, ModelRef, StreamEvent } from '@shared/types'
import { ChatEngine } from '../../src/main/chat/engine'
import { dataPaths } from '../../src/main/paths'
import { ChatStore } from '../../src/main/store/chat-store'
import { SettingsStore } from '../../src/main/store/settings-store'
import { mockModel, type MockOptions } from './helpers/mock-model'

const ref: ModelRef = { providerId: 'mock', modelId: 'mock-echo' }

let root: string
let chats: ChatStore
let settings: SettingsStore
let events: StreamEvent[]

function engine(model: LanguageModel | Error): ChatEngine {
  const registry = {
    languageModel: async () => {
      if (model instanceof Error) throw model
      return model
    },
    describe: async () => ({ kind: 'mock' as const, caps: { vision: false, tools: false, reasoning: false } })
  }
  return new ChatEngine({ chats, settings, registry, emit: (e) => events.push(e), persistEveryMs: 10 })
}

function model(deltas: string[], opts?: MockOptions): LanguageModel {
  return mockModel(deltas, opts)
}

async function newChat(): Promise<Chat> {
  const chat: Chat = {
    id: 'c1',
    title: 'New chat',
    createdAt: 1,
    updatedAt: 1,
    mode: 'chat',
    pinned: false,
    modelRef: null,
    instructions: '',
    reasoning: false,
    messages: [],
    activeLeafId: null
  }
  await chats.save(chat)
  return chat
}

const text = (parts: { type: string; text?: string }[]) =>
  parts
    .filter((p) => p.type === 'text')
    .map((p) => p.text)
    .join('')

const hi = [{ type: 'text' as const, text: 'Hi there, how are you?' }]

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nobu-engine-'))
  const paths = dataPaths(root)
  chats = new ChatStore(paths)
  settings = new SettingsStore(paths)
  events = []
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('ChatEngine', () => {
  test('streams a reply, saves it and names the chat', async () => {
    await newChat()
    const e = engine(model(['Hello', ' world'], { title: 'Friendly Greeting' }))
    const { userMessageId, assistantMessageId } = await e.send({ chatId: 'c1', parentId: null, parts: hi, modelRef: ref })
    await e.idle('c1')

    const deltas = events.filter((x) => x.type === 'text-delta').map((x) => (x.type === 'text-delta' ? x.text : ''))
    expect(deltas.join('')).toBe('Hello world')
    expect(events.some((x) => x.type === 'done' && x.messageId === assistantMessageId)).toBe(true)
    expect(events.find((x) => x.type === 'title')).toMatchObject({ title: 'Friendly Greeting' })

    const saved = (await chats.get('c1'))!
    const reply = saved.messages.find((m) => m.id === assistantMessageId)!
    expect(reply).toMatchObject({ status: 'done', parentId: userMessageId, modelRef: ref })
    expect(text(reply.parts)).toBe('Hello world')
    expect(saved.activeLeafId).toBe(assistantMessageId)
    expect(saved.title).toBe('Friendly Greeting')
    expect(saved.modelRef).toEqual(ref)
  })

  test('title falls back to the start of the first message', async () => {
    await newChat()
    const e = engine(model(['ok'], { titleFails: true }))
    await e.send({ chatId: 'c1', parentId: null, parts: hi, modelRef: ref })
    await e.idle('c1')
    expect((await chats.get('c1'))!.title).toBe('Hi there, how are you?')
  })

  test('a provider error mid-stream keeps the partial text and records the error', async () => {
    await newChat()
    const e = engine(model(['Hello', ' world'], { failAfter: 1 }))
    const { assistantMessageId } = await e.send({ chatId: 'c1', parentId: null, parts: hi, modelRef: ref })
    await e.idle('c1')

    expect(events.at(-1)).toMatchObject({ type: 'error', messageId: assistantMessageId })
    const reply = (await chats.get('c1'))!.messages.find((m) => m.id === assistantMessageId)!
    expect(reply.status).toBe('error')
    expect(text(reply.parts)).toBe('Hello')
    expect(reply.error).toContain('boom')
  })

  test('a missing API key ends the reply with that error', async () => {
    await newChat()
    const e = engine(new Error('Add an API key for OpenAI in Settings → Models.'))
    const { assistantMessageId } = await e.send({ chatId: 'c1', parentId: null, parts: hi, modelRef: ref })
    await e.idle('c1')
    expect(events.at(-1)).toMatchObject({ type: 'error', message: 'Add an API key for OpenAI in Settings → Models.' })
    const reply = (await chats.get('c1'))!.messages.find((m) => m.id === assistantMessageId)!
    expect(reply.status).toBe('error')
  })

  test('stop keeps what arrived so far', async () => {
    await newChat()
    const e = engine(model(['a', 'b', 'c', 'd', 'e', 'f'], { delayMs: 40 }))
    const { assistantMessageId } = await e.send({ chatId: 'c1', parentId: null, parts: hi, modelRef: ref })
    await new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        if (events.some((x) => x.type === 'text-delta')) {
          clearInterval(timer)
          resolve()
        }
      }, 5)
    })
    e.stop('c1')
    await e.idle('c1')

    expect(events.at(-1)).toMatchObject({ type: 'stopped', messageId: assistantMessageId })
    const reply = (await chats.get('c1'))!.messages.find((m) => m.id === assistantMessageId)!
    expect(reply.status).toBe('stopped')
    expect(text(reply.parts).length).toBeGreaterThan(0)
    expect(text(reply.parts).length).toBeLessThan(6)
  })

  test('regenerate adds a second reply under the same message', async () => {
    await newChat()
    const e = engine(model(['one']))
    const first = await e.send({ chatId: 'c1', parentId: null, parts: hi, modelRef: ref })
    await e.idle('c1')
    const { assistantMessageId } = await e.regenerate('c1', first.userMessageId)
    await e.idle('c1')

    const saved = (await chats.get('c1'))!
    const replies = saved.messages.filter((m) => m.parentId === first.userMessageId)
    expect(replies.map((m) => m.id)).toEqual([first.assistantMessageId, assistantMessageId])
    expect(saved.activeLeafId).toBe(assistantMessageId)
  })

  test('editing a message creates a sibling branch', async () => {
    await newChat()
    const e = engine(model(['ok']))
    await e.send({ chatId: 'c1', parentId: null, parts: hi, modelRef: ref })
    await e.idle('c1')
    const edited = await e.send({ chatId: 'c1', parentId: null, parts: [{ type: 'text', text: 'Edited' }], modelRef: ref })
    await e.idle('c1')

    const saved = (await chats.get('c1'))!
    expect(saved.messages.filter((m) => m.role === 'user' && m.parentId === null)).toHaveLength(2)
    expect(saved.activeLeafId).toBe(edited.assistantMessageId)
  })

  test('a slow title does not block the next message once the reply is done', async () => {
    await newChat()
    const e = engine(model(['ok'], { titleDelayMs: 300 }))
    const first = await e.send({ chatId: 'c1', parentId: null, parts: hi, modelRef: ref })
    await new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        if (events.some((x) => x.type === 'done' && x.messageId === first.assistantMessageId)) {
          clearInterval(timer)
          resolve()
        }
      }, 5)
    })
    await expect(
      e.send({ chatId: 'c1', parentId: first.assistantMessageId, parts: [{ type: 'text', text: 'next' }], modelRef: ref })
    ).resolves.toBeTruthy()
    await e.idle('c1')
  })

  test('a second send while a reply is streaming is refused', async () => {
    await newChat()
    const e = engine(model(['a', 'b', 'c'], { delayMs: 30 }))
    await e.send({ chatId: 'c1', parentId: null, parts: hi, modelRef: ref })
    await expect(e.send({ chatId: 'c1', parentId: null, parts: hi, modelRef: ref })).rejects.toThrow(/already/)
    await e.idle('c1')
  })
})
