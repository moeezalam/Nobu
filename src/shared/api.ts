import type {
  Chat,
  ChatSummary,
  DeepPartial,
  Part,
  ProviderConfig,
  ProviderView,
  SendInput,
  Settings,
  StreamEvent
} from './types'

export type ChatPatch = Partial<Pick<Chat, 'title' | 'pinned' | 'modelRef' | 'instructions' | 'reasoning' | 'activeLeafId'>>
export type FontSlot = 'sans' | 'serif' | 'mono'
export type ProviderTestResult = { ok: true; modelCount: number } | { ok: false; error: string }

/** Everything the renderer can ask of the main process. Exposed as `window.nobu`. */
export interface NobuApi {
  chats: {
    list(): Promise<ChatSummary[]>
    get(id: string): Promise<Chat | null>
    create(): Promise<Chat>
    update(id: string, patch: ChatPatch): Promise<Chat>
    delete(id: string): Promise<void>
    search(q: string): Promise<ChatSummary[]>
  }
  chat: {
    send(input: SendInput): Promise<{ userMessageId: string; assistantMessageId: string }>
    regenerate(chatId: string, userMessageId: string): Promise<{ assistantMessageId: string }>
    stop(chatId: string): Promise<void>
    onEvent(cb: (e: StreamEvent) => void): () => void
  }
  settings: {
    get(): Promise<Settings>
    update(patch: DeepPartial<Settings>): Promise<Settings>
  }
  providers: {
    list(): Promise<ProviderView[]>
    save(p: ProviderConfig): Promise<ProviderView[]>
    remove(id: string): Promise<ProviderView[]>
    setKey(id: string, key: string | null): Promise<ProviderView[]>
    test(id: string): Promise<ProviderTestResult>
    refreshModels(id: string): Promise<ProviderView[]>
  }
  files: {
    pickAttachments(chatId: string): Promise<{ parts: Part[]; errors: string[] }>
    importFont(slot: FontSlot): Promise<Settings>
    fileUrl(absPath: string): string
  }
  app: {
    platform: string
    setTitleBarTheme(mode: 'light' | 'dark'): Promise<void>
    openExternal(url: string): Promise<void>
  }
}

export const IPC = {
  chatsList: 'chats:list',
  chatsGet: 'chats:get',
  chatsCreate: 'chats:create',
  chatsUpdate: 'chats:update',
  chatsDelete: 'chats:delete',
  chatsSearch: 'chats:search',
  chatSend: 'chat:send',
  chatRegenerate: 'chat:regenerate',
  chatStop: 'chat:stop',
  chatEvent: 'chat:event',
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  providersList: 'providers:list',
  providersSave: 'providers:save',
  providersRemove: 'providers:remove',
  providersSetKey: 'providers:set-key',
  providersTest: 'providers:test',
  providersRefresh: 'providers:refresh-models',
  filesPickAttachments: 'files:pick-attachments',
  filesImportFont: 'files:import-font',
  appSetTitleBarTheme: 'app:set-title-bar-theme',
  appOpenExternal: 'app:open-external'
} as const

export const FILE_SCHEME = 'nobu-file'

/** URL the renderer can load for a file inside the data folder (served by main after a path check). */
export function toFileUrl(absPath: string): string {
  return `${FILE_SCHEME}://local/${encodeURIComponent(absPath)}`
}
