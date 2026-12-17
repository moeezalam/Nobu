import { contextBridge, ipcRenderer } from 'electron'
import { IPC, toFileUrl, type NobuApi } from '@shared/api'
import type { StreamEvent } from '@shared/types'

const invoke = (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args)

const api: NobuApi = {
  chats: {
    list: () => invoke(IPC.chatsList),
    get: (id) => invoke(IPC.chatsGet, id),
    create: () => invoke(IPC.chatsCreate),
    update: (id, patch) => invoke(IPC.chatsUpdate, id, patch),
    delete: (id) => invoke(IPC.chatsDelete, id),
    search: (q) => invoke(IPC.chatsSearch, q)
  },
  chat: {
    send: (input) => invoke(IPC.chatSend, input),
    regenerate: (chatId, userMessageId) => invoke(IPC.chatRegenerate, chatId, userMessageId),
    stop: (chatId) => invoke(IPC.chatStop, chatId),
    onEvent: (cb) => {
      const listener = (_e: Electron.IpcRendererEvent, event: StreamEvent) => cb(event)
      ipcRenderer.on(IPC.chatEvent, listener)
      return () => ipcRenderer.removeListener(IPC.chatEvent, listener)
    }
  },
  settings: {
    get: () => invoke(IPC.settingsGet),
    update: (patch) => invoke(IPC.settingsUpdate, patch)
  },
  providers: {
    list: () => invoke(IPC.providersList),
    save: (p) => invoke(IPC.providersSave, p),
    remove: (id) => invoke(IPC.providersRemove, id),
    setKey: (id, key) => invoke(IPC.providersSetKey, id, key),
    test: (id) => invoke(IPC.providersTest, id),
    refreshModels: (id) => invoke(IPC.providersRefresh, id)
  },
  files: {
    pickAttachments: (chatId) => invoke(IPC.filesPickAttachments, chatId),
    importFont: (slot) => invoke(IPC.filesImportFont, slot),
    fileUrl: toFileUrl
  },
  app: {
    platform: process.platform,
    setTitleBarTheme: (mode) => invoke(IPC.appSetTitleBarTheme, mode),
    openExternal: (url) => invoke(IPC.appOpenExternal, url)
  }
}

contextBridge.exposeInMainWorld('nobu', api)
