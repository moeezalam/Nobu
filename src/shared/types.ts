export type ProviderKind = 'anthropic' | 'openai' | 'google' | 'openai-compatible' | 'ollama' | 'mock'

export interface ModelCapabilities {
  vision: boolean
  tools: boolean
  reasoning: boolean
  contextWindow?: number
}

export interface ModelInfo {
  id: string
  label: string
  capabilities: ModelCapabilities
  override?: Partial<ModelCapabilities>
  /** Added by hand in Settings → Models; survives "Refresh models". */
  manual?: boolean
}

export interface ProviderConfig {
  id: string
  kind: ProviderKind
  name: string
  baseURL?: string
  enabled: boolean
  models: ModelInfo[]
}

export interface ProviderView extends ProviderConfig {
  hasKey: boolean
  needsKey: boolean
}

export interface ModelRef {
  providerId: string
  modelId: string
}

export type Part =
  | { type: 'text'; text: string }
  | { type: 'reasoning'; text: string }
  /** `path` is absolute and always inside the data folder. */
  | { type: 'image'; mediaType: string; path: string }
  | { type: 'file'; name: string; mediaType: string; text: string }

export type MessageStatus = 'streaming' | 'done' | 'stopped' | 'error'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  parentId: string | null
  parts: Part[]
  createdAt: number
  modelRef?: ModelRef
  status?: MessageStatus
  error?: string
}

export interface Chat {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  mode: 'chat'
  pinned: boolean
  modelRef: ModelRef | null
  instructions: string
  reasoning: boolean
  messages: Message[]
  activeLeafId: string | null
}

export interface ChatSummary {
  id: string
  title: string
  updatedAt: number
  pinned: boolean
  mode: 'chat'
}

export type ThemeMode = 'light' | 'dark' | 'system'
export type ChatFont = 'default' | 'system' | 'dyslexic' | 'atkinson'
export type UiScale = 0.9 | 1 | 1.1 | 1.25

export interface Settings {
  version: 1
  profile: { fullName: string; callName: string }
  personalInstructions: string
  notifications: boolean
  appearance: {
    theme: ThemeMode
    chatFont: ChatFont
    uiScale: UiScale
    customFonts: { sans?: string; serif?: string; mono?: string }
  }
  providers: ProviderConfig[]
  defaultModel: ModelRef | null
  baseSystemPrompt: string
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (infer U)[] ? U[] : T[K] extends object ? DeepPartial<T[K]> : T[K]
}

export type StreamEvent = { chatId: string; messageId: string } & (
  | { type: 'text-delta'; text: string }
  | { type: 'reasoning-delta'; text: string }
  | { type: 'done' }
  | { type: 'stopped' }
  | { type: 'error'; message: string }
  | { type: 'title'; title: string }
)

export interface SendInput {
  chatId: string
  parentId: string | null
  parts: Part[]
  modelRef: ModelRef
}
