import { copyFile, mkdir } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { nanoid } from 'nanoid'
import { IPC, type ChatPatch, type FontSlot } from '@shared/api'
import type { Chat, DeepPartial, Part, ProviderConfig, SendInput, Settings } from '@shared/types'
import { AttachmentError, importAttachment } from './attachments'
import { ChatEngine, DEFAULT_TITLE } from './chat/engine'
import { isAllowedExternal, isSafeId, resolveDataFile, sanitizeProviderSave } from './guards'
import type { DataPaths } from './paths'
import { defaultProviders } from './providers/defaults'
import { autoRefreshTargets, mergeModels, ProviderRegistry, secretKeyFor } from './providers/registry'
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
    await engine.replyIdle(id)
    await chats.delete(id)
  })
  handle(IPC.chatsSearch, (q: string) => chats.search(String(q)))

  handle(IPC.chatSend, (input: SendInput) => {
    assert(isSafeId(input?.chatId), 'Unknown chat.')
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

  // Model lists load by themselves (spec 7.10 "auto-fetch"): an enabled provider that is ready but
  // has no models is refreshed when the list is asked for, at most once every few minutes.
  const lastTried = new Map<string, number>()
  const refreshModels = async (id: string): Promise<void> => {
    const fetched = await registry.listRemoteModels(id)
    const { providers } = await settings.get()
    const p = providers.find((x) => x.id === id)
    if (p) {
      p.models = mergeModels(p.models, fetched)
      await settings.setProviders(providers)
    }
  }
  const autoRefresh = async (): Promise<void> => {
    const now = Date.now()
    const targets = autoRefreshTargets(await registry.views(), lastTried, now)
    targets.forEach((id) => lastTried.set(id, now))
    // Unreachable local servers are normal (Ollama not started); the Models page shows why on Test.
    await Promise.all(targets.map((id) => refreshModels(id).catch(() => {})))
  }

  handle(IPC.providersList, async () => {
    await autoRefresh()
    return registry.views()
  })
  handle(IPC.providersSave, async (p: ProviderConfig) => {
    const { providers } = await settings.get()
    const { config, dropKey } = sanitizeProviderSave(providers, p)
    const i = providers.findIndex((x) => x.id === config.id)
    if (i >= 0) providers[i] = config
    else providers.push(config)
    await settings.setProviders(providers)
    // A key is only ever sent to the server it was entered for.
    if (dropKey) await secrets.set(secretKeyFor(config.id), null)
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
    assert(isSafeId(id), 'Invalid provider id.')
    const value = typeof key === 'string' && key.trim() ? key.trim() : null
    await secrets.set(secretKeyFor(id), value)
    if (value) {
      // Saving a key means "use this provider": switch it on so its models show up.
      const { providers } = await settings.get()
      const p = providers.find((x) => x.id === id)
      if (p && !p.enabled) {
        p.enabled = true
        await settings.setProviders(providers)
      }
      lastTried.delete(id)
    }
    await autoRefresh()
    return registry.views()
  })
  handle(IPC.providersTest, (id: string) => registry.test(id))
  handle(IPC.providersRefresh, async (id: string) => {
    await refreshModels(id)
    return registry.views()
  })

  handle(IPC.filesPickAttachments, async (chatId: string) => {
    assert(isSafeId(chatId) && (await chats.get(chatId)) !== null, 'Unknown chat.')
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
