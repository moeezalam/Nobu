import { copyFile, mkdir } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { nanoid } from 'nanoid'
import { IPC, type ChatPatch, type FontSlot } from '@shared/api'
import type { Chat, DeepPartial, Part, ProviderConfig, ProviderKind, SendInput, Settings } from '@shared/types'
import { AttachmentError, importAttachment } from './attachments'
import { ChatEngine, DEFAULT_TITLE } from './chat/engine'
import { isAllowedExternal, resolveDataFile } from './guards'
import type { DataPaths } from './paths'
import { defaultProviders } from './providers/defaults'
import { mergeModels, ProviderRegistry, secretKeyFor } from './providers/registry'
import type { SecretStore } from './secrets'
import type { ChatStore } from './store/chat-store'
import type { SettingsStore } from './store/settings-store'

export interface IpcDeps {
  chats: ChatStore
  settings: SettingsStore
  registry: ProviderRegistry
  engine: ChatEngine
  secrets: SecretStore
  paths: DataPaths
  win: () => BrowserWindow | null
}

const PROVIDER_KINDS: ProviderKind[] = ['anthropic', 'openai', 'google', 'openai-compatible', 'ollama']
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/
const FONT_SLOTS: FontSlot[] = ['sans', 'serif', 'mono']

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message)
}

/** Image parts may only point at files this chat already imported into the data folder. */
function checkParts(parts: Part[], chatId: string, paths: DataPaths): void {
  assert(Array.isArray(parts) && parts.length > 0, 'Message is empty.')
  for (const p of parts) {
    if (p.type === 'image') {
      assert(resolveDataFile(paths.attachmentsDir(chatId), p.path) !== null, 'Attachment is outside this chat.')
    } else {
      assert(p.type === 'text' || p.type === 'file', `Unsupported message part "${(p as Part).type}".`)
    }
  }
}

function applyPatch(chat: Chat, patch: ChatPatch): void {
  if (patch.title !== undefined) {
    const title = String(patch.title).trim().slice(0, 200)
    if (title) chat.title = title
  }
  if (patch.pinned !== undefined) chat.pinned = Boolean(patch.pinned)
  if (patch.instructions !== undefined) chat.instructions = String(patch.instructions)
  if (patch.reasoning !== undefined) chat.reasoning = Boolean(patch.reasoning)
  if (patch.modelRef !== undefined) chat.modelRef = patch.modelRef
  if (patch.activeLeafId !== undefined) {
    assert(patch.activeLeafId === null || chat.messages.some((m) => m.id === patch.activeLeafId), 'Unknown message.')
    chat.activeLeafId = patch.activeLeafId
  }
  chat.updatedAt = Date.now()
}

export function registerIpc(deps: IpcDeps): void {
  const { chats, settings, registry, engine, secrets, paths } = deps
  const handle = (channel: string, fn: (...args: never[]) => unknown) =>
    ipcMain.handle(channel, (_event, ...args) => (fn as (...a: unknown[]) => unknown)(...args))

  handle(IPC.chatsList, () => chats.list())
  handle(IPC.chatsGet, (id: string) => chats.get(id))
  handle(IPC.chatsCreate, async () => {
    const now = Date.now()
    const chat: Chat = {
      id: nanoid(),
      title: DEFAULT_TITLE,
      createdAt: now,
      updatedAt: now,
      mode: 'chat',
      pinned: false,
      modelRef: (await settings.get()).defaultModel,
      instructions: '',
      reasoning: false,
      messages: [],
      activeLeafId: null
    }
    await chats.save(chat)
    return chat
  })
  handle(IPC.chatsUpdate, (id: string, patch: ChatPatch) => chats.mutate(id, (c) => applyPatch(c, patch)))
  handle(IPC.chatsDelete, async (id: string) => {
    engine.stop(id)
    await engine.idle(id)
    await chats.delete(id)
  })
  handle(IPC.chatsSearch, (q: string) => chats.search(String(q)))

  handle(IPC.chatSend, (input: SendInput) => {
    checkParts(input.parts, input.chatId, paths)
    return engine.send(input)
  })
  handle(IPC.chatRegenerate, (chatId: string, userMessageId: string) => engine.regenerate(chatId, userMessageId))
  handle(IPC.chatStop, (chatId: string) => engine.stop(chatId))

  handle(IPC.settingsGet, () => settings.get())
  handle(IPC.settingsUpdate, (patch: DeepPartial<Settings>) => {
    // Providers have their own validated channel.
    const { providers: _ignored, ...rest } = patch
    return settings.update(rest)
  })

  handle(IPC.providersList, () => registry.views())
  handle(IPC.providersSave, async (p: ProviderConfig) => {
    assert(SAFE_ID.test(p.id) && p.id !== 'mock', 'Invalid provider id.')
    assert(PROVIDER_KINDS.includes(p.kind), 'Invalid provider kind.')
    if (p.baseURL) assert(/^https?:\/\//i.test(p.baseURL), 'Base URL must start with http:// or https://')
    const { providers } = await settings.get()
    const clean: ProviderConfig = {
      id: p.id,
      kind: p.kind,
      name: String(p.name).trim() || p.id,
      baseURL: p.baseURL?.trim() || undefined,
      enabled: Boolean(p.enabled),
      models: Array.isArray(p.models) ? p.models : []
    }
    const i = providers.findIndex((x) => x.id === p.id)
    if (i >= 0) providers[i] = clean
    else providers.push(clean)
    await settings.setProviders(providers)
    return registry.views()
  })
  handle(IPC.providersRemove, async (id: string) => {
    assert(!defaultProviders().some((d) => d.id === id), 'Built-in providers can be disabled but not removed.')
    const { providers } = await settings.get()
    await settings.setProviders(providers.filter((p) => p.id !== id))
    await secrets.set(secretKeyFor(id), null)
    return registry.views()
  })
  handle(IPC.providersSetKey, async (id: string, key: string | null) => {
    assert(SAFE_ID.test(id), 'Invalid provider id.')
    await secrets.set(secretKeyFor(id), typeof key === 'string' && key.trim() ? key.trim() : null)
    return registry.views()
  })
  handle(IPC.providersTest, (id: string) => registry.test(id))
  handle(IPC.providersRefresh, async (id: string) => {
    const fetched = await registry.listRemoteModels(id)
    const { providers } = await settings.get()
    const p = providers.find((x) => x.id === id)
    if (p) {
      p.models = mergeModels(p.models, fetched)
      await settings.setProviders(providers)
    }
    return registry.views()
  })

  handle(IPC.filesPickAttachments, async (chatId: string) => {
    const win = deps.win()
    const opts: Electron.OpenDialogOptions = {
      title: 'Attach files',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Images and text', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'txt', 'md', 'json', 'csv', 'html', 'css', 'xml', 'ts', 'tsx', 'js', 'py', 'c', 'cpp', 'h', 'java', 'go', 'rs', 'yaml', 'yml', 'toml', 'ini', 'log', 'sql', 'sh', 'ps1'] },
        { name: 'All files', extensions: ['*'] }
      ]
    }
    const picked = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    const parts: Part[] = []
    const errors: string[] = []
    for (const file of picked.canceled ? [] : picked.filePaths) {
      try {
        parts.push(await importAttachment(file, chatId, paths))
      } catch (err) {
        errors.push(err instanceof AttachmentError ? err.message : `Could not attach ${file}: ${(err as Error).message}`)
      }
    }
    return { parts, errors }
  })
  handle(IPC.filesImportFont, async (slot: FontSlot) => {
    assert(FONT_SLOTS.includes(slot), 'Invalid font slot.')
    const win = deps.win()
    const opts: Electron.OpenDialogOptions = {
      title: 'Choose a font file',
      properties: ['openFile'],
      filters: [{ name: 'Fonts', extensions: ['woff2', 'woff', 'ttf', 'otf'] }]
    }
    const picked = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    if (picked.canceled || !picked.filePaths[0]) return settings.get()
    const src = picked.filePaths[0]
    const ext = extname(src).toLowerCase()
    assert(['.woff2', '.woff', '.ttf', '.otf'].includes(ext), 'Choose a .woff2, .woff, .ttf or .otf file.')
    await mkdir(paths.fontsDir, { recursive: true })
    const dest = join(paths.fontsDir, `${slot}-${nanoid(8)}${ext}`)
    await copyFile(src, dest)
    return settings.update({ appearance: { customFonts: { [slot]: dest } } })
  })

  handle(IPC.appSetTitleBarTheme, (mode: 'light' | 'dark') => {
    const win = deps.win()
    if (!win || process.platform === 'darwin') return
    win.setTitleBarOverlay({ color: '#00000000', symbolColor: mode === 'dark' ? '#ffffff' : '#0b0b0b', height: 40 })
  })
  handle(IPC.appOpenExternal, async (url: string) => {
    assert(isAllowedExternal(url), 'Only web and mail links can be opened.')
    await shell.openExternal(url)
  })
}
