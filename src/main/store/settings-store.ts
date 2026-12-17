import type { DeepPartial, ProviderConfig, Settings } from '@shared/types'
import type { DataPaths } from '../paths'
import { defaultProviders } from '../providers/defaults'
import { readJson, writeJsonAtomic, WriteQueue } from './json-file'

export function defaultSettings(): Settings {
  return {
    version: 1,
    profile: { fullName: '', callName: '' },
    personalInstructions: '',
    notifications: true,
    appearance: { theme: 'system', chatFont: 'default', uiScale: 1, customFonts: {} },
    providers: defaultProviders(),
    defaultModel: null,
    baseSystemPrompt: 'You are Nobu, a helpful assistant. Answer clearly and accurately. Use Markdown for formatting.'
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Objects merge key by key; arrays and scalars from `patch` replace. */
export function deepMerge<T>(base: T, patch: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(patch)) return (patch === undefined ? base : patch) as T
  const out: Record<string, unknown> = { ...base }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue
    out[k] = isPlainObject(out[k]) && isPlainObject(v) ? deepMerge(out[k], v) : v
  }
  return out as T
}

export class SettingsStore {
  private cache: Settings | null = null
  private readonly queue = new WriteQueue()

  constructor(private readonly paths: DataPaths) {}

  async get(): Promise<Settings> {
    if (!this.cache) {
      const stored = await readJson<DeepPartial<Settings>>(this.paths.settings)
      this.cache = deepMerge(defaultSettings(), stored ?? {})
    }
    return structuredClone(this.cache)
  }

  /** Updates are queued so two concurrent patches both land. */
  update(patch: DeepPartial<Settings>): Promise<Settings> {
    return this.queue.run(async () => {
      const next = deepMerge(await this.get(), patch)
      await writeJsonAtomic(this.paths.settings, next)
      this.cache = next
      return structuredClone(next)
    })
  }

  async setProviders(providers: ProviderConfig[]): Promise<Settings> {
    return this.update({ providers })
  }
}
