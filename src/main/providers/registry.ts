import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogle } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { LanguageModel } from 'ai'
import { effectiveCapabilities } from '@shared/capabilities'
import type { ModelCapabilities, ModelInfo, ModelRef, ProviderConfig, ProviderKind, ProviderView } from '@shared/types'
import type { SecretStore } from '../secrets'
import type { SettingsStore } from '../store/settings-store'
import { capabilitiesFor } from './catalog'
import { createMockModel } from './mock'

const ANTHROPIC_BASE = 'https://api.anthropic.com/v1'
const OPENAI_BASE = 'https://api.openai.com/v1'
const GOOGLE_BASE = 'https://generativelanguage.googleapis.com/v1beta'

const MOCK_PROVIDER: ProviderConfig = {
  id: 'mock',
  kind: 'mock',
  name: 'Mock',
  enabled: true,
  models: [{ id: 'mock-echo', label: 'Mock Echo', capabilities: { vision: true, tools: false, reasoning: true } }]
}

export type TestResult = { ok: true; modelCount: number } | { ok: false; error: string }

export const secretKeyFor = (providerId: string): string => `provider/${providerId}`

function needsKey(p: ProviderConfig): boolean {
  return p.kind === 'anthropic' || p.kind === 'openai' || p.kind === 'google' || p.id === 'openrouter'
}

/** Fetched order wins; user overrides carry over by id; manually added models are kept. */
export function mergeModels(existing: ModelInfo[], fetched: ModelInfo[]): ModelInfo[] {
  const old = new Map(existing.map((m) => [m.id, m]))
  const merged = fetched.map((m) => {
    const prev = old.get(m.id)
    return prev?.override ? { ...m, override: prev.override } : m
  })
  const fetchedIds = new Set(fetched.map((m) => m.id))
  return [...merged, ...existing.filter((m) => m.manual && !fetchedIds.has(m.id))]
}

export const AUTO_REFRESH_EVERY_MS = 5 * 60_000

/** Providers whose model list should be fetched automatically: enabled, usable, still empty, not tried recently. */
export function autoRefreshTargets(views: ProviderView[], lastTried: Map<string, number>, now: number): string[] {
  return views
    .filter((p) => p.enabled && p.kind !== 'mock' && p.models.length === 0 && (!p.needsKey || p.hasKey))
    .filter((p) => now - (lastTried.get(p.id) ?? -Infinity) >= AUTO_REFRESH_EVERY_MS)
    .map((p) => p.id)
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '')
}

export class ProviderRegistry {
  private readonly fetch: typeof fetch

  constructor(
    private readonly deps: { settings: SettingsStore; secrets: SecretStore; fetch?: typeof fetch; mock?: boolean }
  ) {
    this.fetch = deps.fetch ?? globalThis.fetch
  }

  private async configs(): Promise<ProviderConfig[]> {
    const { providers } = await this.deps.settings.get()
    return this.deps.mock ? [...providers, MOCK_PROVIDER] : providers
  }

  private async config(providerId: string): Promise<ProviderConfig> {
    const p = (await this.configs()).find((c) => c.id === providerId)
    if (!p) throw new Error(`Unknown provider "${providerId}".`)
    return p
  }

  async views(): Promise<ProviderView[]> {
    return Promise.all(
      (await this.configs()).map(async (p) => ({
        ...p,
        hasKey: await this.deps.secrets.has(secretKeyFor(p.id)),
        needsKey: needsKey(p)
      }))
    )
  }

  async describe(ref: ModelRef): Promise<{ kind: ProviderKind; caps: ModelCapabilities }> {
    const p = await this.config(ref.providerId)
    const model = p.models.find((m) => m.id === ref.modelId)
    return { kind: p.kind, caps: model ? effectiveCapabilities(model) : capabilitiesFor(p.kind, ref.modelId) }
  }

  private async key(p: ProviderConfig): Promise<string | undefined> {
    const key = await this.deps.secrets.get(secretKeyFor(p.id))
    if (!key && needsKey(p)) throw new Error(`Add an API key for ${p.name} in Settings → Models.`)
    return key ?? undefined
  }

  async languageModel(ref: ModelRef): Promise<LanguageModel> {
    const p = await this.config(ref.providerId)
    const apiKey = await this.key(p)
    const fetch = this.fetch
    switch (p.kind) {
      case 'anthropic':
        return createAnthropic({ apiKey, fetch })(ref.modelId)
      case 'openai':
        return createOpenAI({ apiKey, fetch })(ref.modelId)
      case 'google':
        return createGoogle({ apiKey, fetch })(ref.modelId)
      case 'ollama':
        return createOpenAICompatible({ name: 'ollama', baseURL: `${trimSlash(p.baseURL ?? '')}/v1`, fetch }).chatModel(ref.modelId)
      case 'openai-compatible':
        return createOpenAICompatible({ name: p.id, baseURL: trimSlash(p.baseURL ?? ''), apiKey, fetch }).chatModel(ref.modelId)
      case 'mock':
        return createMockModel()
    }
  }

  private async getJson(p: ProviderConfig, url: string, headers: Record<string, string>, body?: unknown): Promise<unknown> {
    let res: Response
    try {
      res = await this.fetch(
        url,
        body === undefined
          ? { headers, signal: AbortSignal.timeout(10_000) }
          : { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) }
      )
    } catch (err) {
      const base = p.baseURL ? trimSlash(p.baseURL) : new URL(url).origin
      const detail = err instanceof Error ? ((err.cause as Error | undefined)?.message ?? err.message) : String(err)
      throw new Error(`Can't reach ${p.name} at ${base} (${detail}). Is it running?`)
    }
    if (res.status === 401 || res.status === 403) throw new Error(`${p.name} rejected the API key (HTTP ${res.status}).`)
    if (!res.ok) throw new Error(`${p.name} returned HTTP ${res.status} ${res.statusText}.`.trim())
    try {
      return await res.json()
    } catch {
      throw new Error(`${p.name} returned a response that isn't JSON.`)
    }
  }

  private info(p: ProviderConfig, id: string, label = id, extra: Partial<ModelCapabilities> = {}): ModelInfo {
    return { id, label, capabilities: { ...capabilitiesFor(p.kind, id), ...extra } }
  }

  async listRemoteModels(providerId: string): Promise<ModelInfo[]> {
    const p = await this.config(providerId)
    const key = await this.key(p)
    switch (p.kind) {
      case 'mock':
        return MOCK_PROVIDER.models
      case 'ollama': {
        const base = trimSlash(p.baseURL ?? '')
        const body = (await this.getJson(p, `${base}/api/tags`, {})) as { models?: { name: string }[] }
        const described = await Promise.all((body.models ?? []).map((m) => this.describeOllamaModel(p, base, m.name)))
        return described.filter((m): m is ModelInfo => m !== null)
      }
      case 'anthropic': {
        const body = (await this.getJson(p, `${ANTHROPIC_BASE}/models?limit=1000`, {
          'x-api-key': key ?? '',
          'anthropic-version': '2023-06-01'
        })) as { data?: { id: string; display_name?: string }[] }
        return (body.data ?? []).map((m) => this.info(p, m.id, m.display_name ?? m.id))
      }
      case 'openai': {
        const body = (await this.getJson(p, `${OPENAI_BASE}/models`, { authorization: `Bearer ${key}` })) as { data?: { id: string }[] }
        const chat = /^(gpt-|o\d|chatgpt)/
        const notChat = /(embedding|whisper|tts|dall-e|image|audio|realtime|moderation|transcribe|search)/
        return (body.data ?? [])
          .map((m) => m.id)
          .filter((id) => chat.test(id) && !notChat.test(id))
          .sort()
          .map((id) => this.info(p, id))
      }
      case 'google': {
        const body = (await this.getJson(p, `${GOOGLE_BASE}/models?pageSize=1000`, { 'x-goog-api-key': key ?? '' })) as {
          models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[]
        }
        return (body.models ?? [])
          .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
          .map((m) => this.info(p, m.name.replace(/^models\//, ''), m.displayName))
      }
      case 'openai-compatible': {
        const headers: Record<string, string> = key ? { authorization: `Bearer ${key}` } : {}
        const body = (await this.getJson(p, `${trimSlash(p.baseURL ?? '')}/models`, headers)) as {
          data?: {
            id: string
            name?: string
            context_length?: number
            architecture?: { input_modalities?: string[] }
            supported_parameters?: string[]
          }[]
        }
        return (body.data ?? []).map((m) => {
          // OpenRouter reports modalities and parameters; use them when present.
          const extra: Partial<ModelCapabilities> = {}
          if (m.architecture?.input_modalities) extra.vision = m.architecture.input_modalities.includes('image')
          if (m.supported_parameters) {
            extra.tools = m.supported_parameters.includes('tools')
            extra.reasoning = m.supported_parameters.includes('reasoning')
          }
          if (m.context_length) extra.contextWindow = m.context_length
          return this.info(p, m.id, m.name ?? m.id, extra)
        })
      }
    }
  }

  /**
   * Ollama reports each model's abilities via POST /api/show (`capabilities`: completion, vision,
   * tools, thinking, embedding…). Embedding-only models are dropped; if the call fails, the
   * built-in catalog guesses from the name.
   */
  private async describeOllamaModel(p: ProviderConfig, base: string, name: string): Promise<ModelInfo | null> {
    let shown: { capabilities?: string[]; model_info?: Record<string, unknown> }
    try {
      shown = (await this.getJson(p, `${base}/api/show`, {}, { model: name })) as typeof shown
    } catch {
      return this.info(p, name)
    }
    const caps = shown.capabilities
    if (!Array.isArray(caps)) return this.info(p, name)
    if (!caps.includes('completion')) return null
    const info = shown.model_info ?? {}
    const arch = info['general.architecture']
    const context = typeof arch === 'string' ? info[`${arch}.context_length`] : undefined
    return {
      id: name,
      label: name,
      capabilities: {
        vision: caps.includes('vision'),
        tools: caps.includes('tools'),
        reasoning: caps.includes('thinking'),
        ...(typeof context === 'number' ? { contextWindow: context } : {})
      }
    }
  }

  async test(providerId: string): Promise<TestResult> {
    try {
      return { ok: true, modelCount: (await this.listRemoteModels(providerId)).length }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }
}
