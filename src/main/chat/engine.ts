import { readFile as fsReadFile } from 'node:fs/promises'
import { generateText, streamText } from 'ai'
import { nanoid } from 'nanoid'
import { activePath } from '@shared/tree'
import type { Chat, Message, ModelRef, SendInput, StreamEvent } from '@shared/types'
import { reasoningOptions } from '../providers/reasoning'
import type { ProviderRegistry } from '../providers/registry'
import type { ChatStore } from '../store/chat-store'
import type { SettingsStore } from '../store/settings-store'
import { buildInstructions } from './prompt'
import { toModelMessages } from './to-model-messages'

export const DEFAULT_TITLE = 'New chat'

export interface EngineDeps {
  chats: ChatStore
  settings: SettingsStore
  registry: Pick<ProviderRegistry, 'languageModel' | 'describe'>
  emit: (e: StreamEvent) => void
  persistEveryMs?: number
  readFile?: (p: string) => Promise<Uint8Array>
  log?: (msg: string) => void
}

interface Run {
  controller: AbortController
  done: Promise<void>
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  if (typeof err === 'string') return err
  try {
    return JSON.stringify(err)
  } catch {
    return String(err)
  }
}

function firstText(m: Message | undefined): string {
  return m?.parts.find((p) => p.type === 'text')?.text ?? ''
}

export function fallbackTitle(userText: string): string {
  const oneLine = userText.replace(/\s+/g, ' ').trim()
  if (!oneLine) return DEFAULT_TITLE
  return oneLine.length <= 40 ? oneLine : `${oneLine.slice(0, 40).trim()}…`
}

export class ChatEngine {
  private readonly runs = new Map<string, Run>()
  /** Title naming runs after the reply slot is released, so it never blocks the next message. */
  private readonly titles = new Map<string, Promise<void>>()
  private readonly persistEveryMs: number
  private readonly readFile: (p: string) => Promise<Uint8Array>
  private readonly log: (msg: string) => void

  constructor(private readonly deps: EngineDeps) {
    this.persistEveryMs = deps.persistEveryMs ?? 1000
    this.readFile = deps.readFile ?? fsReadFile
    this.log = deps.log ?? (() => {})
  }

  /** Adds the user's message (a new branch when `parentId` points above the current leaf) and streams a reply. */
  async send(input: SendInput): Promise<{ userMessageId: string; assistantMessageId: string }> {
    const release = this.reserve(input.chatId)
    try {
      const now = Date.now()
      const user: Message = { id: nanoid(), role: 'user', parentId: input.parentId, parts: input.parts, createdAt: now }
      const assistant = this.placeholder(user.id, input.modelRef, now + 1)
      const chat = await this.deps.chats.mutate(input.chatId, (c) => {
        if (input.parentId !== null && !c.messages.some((m) => m.id === input.parentId)) {
          throw new Error('The message you replied to no longer exists.')
        }
        c.messages.push(user, assistant)
        c.activeLeafId = assistant.id
        c.modelRef = input.modelRef
        c.updatedAt = now
      })
      this.start(chat, assistant, release)
      return { userMessageId: user.id, assistantMessageId: assistant.id }
    } catch (err) {
      release.fail()
      throw err
    }
  }

  /** New reply to an existing user message, kept as a sibling of the earlier replies. */
  async regenerate(chatId: string, userMessageId: string): Promise<{ assistantMessageId: string }> {
    const release = this.reserve(chatId)
    try {
      let assistant: Message | null = null
      const chat = await this.deps.chats.mutate(chatId, (c) => {
        const user = c.messages.find((m) => m.id === userMessageId && m.role === 'user')
        if (!user) throw new Error('That message no longer exists.')
        if (!c.modelRef) throw new Error('Pick a model first.')
        assistant = this.placeholder(user.id, c.modelRef, Date.now())
        c.messages.push(assistant)
        c.activeLeafId = assistant.id
        c.updatedAt = Date.now()
      })
      this.start(chat, assistant!, release)
      return { assistantMessageId: assistant!.id }
    } catch (err) {
      release.fail()
      throw err
    }
  }

  stop(chatId: string): void {
    this.runs.get(chatId)?.controller.abort()
  }

  /** Resolves once the current reply (if any) is finished and saved. */
  replyIdle(chatId: string): Promise<void> {
    return this.runs.get(chatId)?.done ?? Promise.resolve()
  }

  /** Resolves once the reply and any background title naming for this chat are done. */
  async idle(chatId: string): Promise<void> {
    await this.replyIdle(chatId)
    await this.titles.get(chatId)
  }

  private placeholder(parentId: string, modelRef: ModelRef, createdAt: number): Message {
    return { id: nanoid(), role: 'assistant', parentId, parts: [], createdAt, modelRef, status: 'streaming' }
  }

  /** Claims the chat's single streaming slot synchronously, so two sends can't race. */
  private reserve(chatId: string): { controller: AbortController; finish: () => void; fail: () => void } {
    if (this.runs.has(chatId)) throw new Error('A reply is already in progress in this chat.')
    const controller = new AbortController()
    let resolve!: () => void
    const done = new Promise<void>((r) => (resolve = r))
    this.runs.set(chatId, { controller, done })
    const finish = () => {
      this.runs.delete(chatId)
      resolve()
    }
    return { controller, finish, fail: finish }
  }

  private start(chat: Chat, assistant: Message, slot: { controller: AbortController; finish: () => void }): void {
    void this.run(chat, assistant, slot.controller)
      .catch((err) => {
        this.log(`Reply failed unexpectedly: ${errorMessage(err)}`)
        return false
      })
      .then((succeeded) => {
        slot.finish()
        if (succeeded) this.startTitle(chat.id, assistant)
      })
  }

  private startTitle(chatId: string, reply: Message): void {
    const job = this.nameChat(chatId, reply, reply.modelRef!)
      .catch((err) => this.log(`Naming chat failed: ${errorMessage(err)}`))
      .finally(() => {
        if (this.titles.get(chatId) === job) this.titles.delete(chatId)
      })
    this.titles.set(chatId, job)
  }

  private persist(chatId: string, msg: Message): Promise<void> {
    const snapshot = structuredClone(msg)
    return this.deps.chats
      .mutate(chatId, (c) => {
        const i = c.messages.findIndex((m) => m.id === snapshot.id)
        if (i >= 0) c.messages[i] = snapshot
        c.updatedAt = Date.now()
      })
      .then(
        () => undefined,
        (err) => this.log(`Could not save reply: ${errorMessage(err)}`)
      )
  }

  /** Streams one reply; resolves true when it finished normally (so the chat can be named). */
  private async run(chat: Chat, msg: Message, controller: AbortController): Promise<boolean> {
    const ids = { chatId: chat.id, messageId: msg.id }
    const ref = msg.modelRef!
    let text: { type: 'text'; text: string } | null = null
    let reasoning: { type: 'reasoning'; text: string } | null = null
    let lastSave = Date.now()

    try {
      const [settings, { kind, caps }] = await Promise.all([this.deps.settings.get(), this.deps.registry.describe(ref)])
      const model = await this.deps.registry.languageModel(ref)
      const messages = await toModelMessages(activePath(chat.messages, msg.parentId), caps, this.readFile)
      const result = streamText({
        model,
        instructions: buildInstructions(settings, chat),
        messages,
        abortSignal: controller.signal,
        maxRetries: 1,
        providerOptions: reasoningOptions(kind, chat.reasoning) as Parameters<typeof streamText>[0]['providerOptions']
      })

      for await (const part of result.fullStream) {
        if (part.type === 'text-delta') {
          if (!text) msg.parts.push((text = { type: 'text', text: '' }))
          text.text += part.text
          this.deps.emit({ ...ids, type: 'text-delta', text: part.text })
        } else if (part.type === 'reasoning-delta') {
          if (!reasoning) msg.parts.unshift((reasoning = { type: 'reasoning', text: '' }))
          reasoning.text += part.text
          this.deps.emit({ ...ids, type: 'reasoning-delta', text: part.text })
        } else if (part.type === 'error') {
          throw part.error
        } else if (part.type === 'abort') {
          break
        }
        if (Date.now() - lastSave >= this.persistEveryMs) {
          lastSave = Date.now()
          void this.persist(chat.id, msg)
        }
      }
      msg.status = controller.signal.aborted ? 'stopped' : 'done'
    } catch (err) {
      if (controller.signal.aborted) {
        msg.status = 'stopped'
      } else {
        msg.status = 'error'
        msg.error = errorMessage(err)
      }
    }

    await this.persist(chat.id, msg)
    if (msg.status === 'error') this.deps.emit({ ...ids, type: 'error', message: msg.error ?? 'Unknown error' })
    else if (msg.status === 'stopped') this.deps.emit({ ...ids, type: 'stopped' })
    else this.deps.emit({ ...ids, type: 'done' })
    return msg.status === 'done'
  }

  private async nameChat(chatId: string, reply: Message, ref: ModelRef): Promise<void> {
    const current = await this.deps.chats.get(chatId)
    if (!current || current.title !== DEFAULT_TITLE) return
    const userText = firstText(current.messages.find((m) => m.id === reply.parentId))
    let title = ''
    try {
      const { text } = await generateText({
        model: await this.deps.registry.languageModel(ref),
        prompt: `Write a title of at most 6 words for this conversation. Reply with the title only.\n\nUser: ${userText.slice(0, 500)}\nAssistant: ${firstText(reply).slice(0, 500)}`,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(20_000)
      })
      title = text
        .trim()
        .replace(/^["'“”‘’]+|["'“”‘’.]+$/g, '')
        .trim()
        .slice(0, 80)
    } catch (err) {
      this.log(`Title generation failed: ${errorMessage(err)}`)
    }
    if (!title) title = fallbackTitle(userText)
    await this.deps.chats.mutate(chatId, (c) => {
      if (c.title === DEFAULT_TITLE) c.title = title
    })
    this.deps.emit({ chatId, messageId: reply.id, type: 'title', title })
  }
}
