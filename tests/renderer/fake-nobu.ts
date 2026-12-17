import { vi } from 'vitest'
import type { NobuApi } from '@shared/api'
import type { Chat, ChatSummary, ProviderView, Settings } from '@shared/types'

export function summary(id: string, updatedAt: number, pinned = false): ChatSummary {
  return { id, title: `Chat ${id}`, updatedAt, pinned, mode: 'chat' }
}

export function fakeChat(id: string, extra: Partial<Chat> = {}): Chat {
  return { id, title: 'New chat', createdAt: 1, updatedAt: 1, mode: 'chat', pinned: false, modelRef: null, instructions: '', reasoning: false, messages: [], activeLeafId: null, ...extra }
}

export const testSettings = (): Settings => ({
  version: 1,
  profile: { fullName: 'Test User', callName: 'Tess' },
  personalInstructions: '',
  notifications: true,
  appearance: { theme: 'light', chatFont: 'default', uiScale: 1, customFonts: {} },
  providers: [],
  defaultModel: null,
  baseSystemPrompt: 'base'
})

/** A window.nobu double whose methods are vi.fn()s; override per test. */
export function installFakeNobu(overrides: { summaries?: ChatSummary[]; providers?: ProviderView[] } = {}) {
  const summaries = overrides.summaries ?? []
  const api = {
    chats: {
      list: vi.fn(async () => summaries),
      get: vi.fn(async (_id: string): Promise<Chat | null> => null),
      create: vi.fn(async () => fakeChat('new')),
      update: vi.fn(async (id: string) => fakeChat(id)),
      delete: vi.fn(async () => {}),
      search: vi.fn(async () => summaries)
    },
    chat: {
      send: vi.fn(async () => ({ userMessageId: 'u', assistantMessageId: 'a' })),
      regenerate: vi.fn(async () => ({ assistantMessageId: 'a2' })),
      stop: vi.fn(async () => {}),
      onEvent: vi.fn(() => () => {})
    },
    settings: {
      get: vi.fn(async () => testSettings()),
      update: vi.fn(async () => testSettings())
    },
    providers: {
      list: vi.fn(async () => overrides.providers ?? []),
      save: vi.fn(async () => overrides.providers ?? []),
      remove: vi.fn(async () => overrides.providers ?? []),
      setKey: vi.fn(async () => overrides.providers ?? []),
      test: vi.fn(async () => ({ ok: true as const, modelCount: 0 })),
      refreshModels: vi.fn(async () => overrides.providers ?? [])
    },
    files: {
      pickAttachments: vi.fn(async () => ({ parts: [], errors: [] })),
      importFont: vi.fn(async () => testSettings()),
      fileUrl: (p: string) => `nobu-file://local/${encodeURIComponent(p)}`
    },
    app: {
      platform: 'win32',
      setTitleBarTheme: vi.fn(async () => {}),
      openExternal: vi.fn(async () => {})
    }
  } satisfies NobuApi
  window.nobu = api
  return api
}
