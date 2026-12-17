import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type { ModelInfo, ProviderView } from '@shared/types'
import { dataPaths } from '../../src/main/paths'
import { autoRefreshTargets, mergeModels, ProviderRegistry } from '../../src/main/providers/registry'
import { SecretStore, type Encryptor } from '../../src/main/secrets'
import { SettingsStore } from '../../src/main/store/settings-store'

const plainEncryptor: Encryptor = {
  isAvailable: () => true,
  encrypt: (s) => Buffer.from(s, 'utf8'),
  decrypt: (b) => b.toString('utf8')
}

type FetchStub = (url: string, init?: RequestInit) => Promise<Response>

let root: string
let settings: SettingsStore
let secrets: SecretStore

function registry(fetchStub: FetchStub, mock = false): ProviderRegistry {
  return new ProviderRegistry({ settings, secrets, fetch: fetchStub as typeof fetch, mock })
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const refused: FetchStub = async () => {
  throw new TypeError('fetch failed', { cause: Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }) })
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nobu-registry-'))
  const paths = dataPaths(root)
  settings = new SettingsStore(paths)
  secrets = new SecretStore(paths.secrets, plainEncryptor)
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('ProviderRegistry', () => {
  test('lists Ollama models with the abilities Ollama reports for each', async () => {
    const shown: string[] = []
    const r = registry(async (url, init) => {
      if (url.endsWith('/api/tags')) return json({ models: [{ name: 'gemma4:e4b' }, { name: 'nomic-embed-text' }] })
      if (url.endsWith('/api/show')) {
        const model = JSON.parse(String(init?.body)).model as string
        shown.push(model)
        if (model === 'gemma4:e4b') {
          return json({
            capabilities: ['completion', 'vision', 'tools', 'thinking'],
            model_info: { 'general.architecture': 'gemma4', 'gemma4.context_length': 131072 }
          })
        }
        return json({ capabilities: ['embedding'] })
      }
      throw new Error(`unexpected ${url}`)
    })
    const models = await r.listRemoteModels('ollama')
    expect(shown.sort()).toEqual(['gemma4:e4b', 'nomic-embed-text'])
    // Embedding-only models can't chat, so they are left out of the list.
    expect(models.map((m) => m.id)).toEqual(['gemma4:e4b'])
    expect(models[0]!.capabilities).toEqual({ vision: true, tools: true, reasoning: true, contextWindow: 131072 })
  })

  test('if Ollama cannot describe a model, the built-in list is used', async () => {
    const r = registry(async (url) => {
      if (url.endsWith('/api/tags')) return json({ models: [{ name: 'llama3.2:3b' }] })
      return json({ error: 'boom' }, 500)
    })
    const models = await r.listRemoteModels('ollama')
    expect(models[0]).toMatchObject({ id: 'llama3.2:3b', capabilities: { tools: true, vision: false } })
  })

  test('unreachable Ollama gives a readable error', async () => {
    const result = await registry(refused).test('ollama')
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toContain("Can't reach Ollama at http://localhost:11434")
  })

  test('Ollama with no models connects with zero models', async () => {
    expect(await registry(async () => json({ models: [] })).test('ollama')).toEqual({ ok: true, modelCount: 0 })
  })

  test('HTTP 401 is reported as a rejected key', async () => {
    await secrets.set('provider/openai', 'sk-bad')
    const result = await registry(async () => json({ error: 'nope' }, 401)).test('openai')
    expect(!result.ok && result.error).toMatch(/OpenAI rejected the API key/)
  })

  test('a cloud model without a key cannot be built', async () => {
    await expect(registry(refused).languageModel({ providerId: 'openai', modelId: 'gpt-4o' })).rejects.toThrow(
      'Add an API key for OpenAI in Settings → Models'
    )
  })

  test('views report hasKey and needsKey', async () => {
    await secrets.set('provider/anthropic', 'k')
    const views = await registry(refused).views()
    const byId = Object.fromEntries(views.map((v) => [v.id, v]))
    expect(byId['anthropic']).toMatchObject({ hasKey: true, needsKey: true })
    expect(byId['openai']).toMatchObject({ hasKey: false, needsKey: true })
    expect(byId['ollama']).toMatchObject({ needsKey: false })
    expect(byId['lmstudio']).toMatchObject({ needsKey: false })
    expect(byId['mock']).toBeUndefined()
  })

  test('mock provider appears only when enabled', async () => {
    const views = await registry(refused, true).views()
    const mock = views.find((v) => v.id === 'mock')
    expect(mock).toMatchObject({ enabled: true, needsKey: false })
    expect(mock!.models.map((m) => m.id)).toEqual(['mock-echo'])
  })

  test('describe gives the provider kind and the model capabilities', async () => {
    const d = await registry(refused).describe({ providerId: 'ollama', modelId: 'llava:7b' })
    expect(d.kind).toBe('ollama')
    expect(d.caps.vision).toBe(true)
  })
})

describe('mergeModels', () => {
  const m = (id: string, extra: Partial<ModelInfo> = {}): ModelInfo => ({
    id,
    label: id,
    capabilities: { vision: false, tools: false, reasoning: false },
    ...extra
  })

  test('keeps user overrides by id and follows the fetched order', () => {
    const merged = mergeModels([m('b', { override: { vision: true } }), m('a')], [m('a'), m('b'), m('c')])
    expect(merged.map((x) => x.id)).toEqual(['a', 'b', 'c'])
    expect(merged[1]!.override).toEqual({ vision: true })
  })

  test('keeps manually added models that the server did not list', () => {
    const merged = mergeModels([m('mine', { manual: true }), m('gone')], [m('a')])
    expect(merged.map((x) => x.id)).toEqual(['a', 'mine'])
  })
})

describe('autoRefreshTargets', () => {
  const view = (id: string, extra: Partial<ProviderView> = {}): ProviderView => ({
    id,
    kind: 'ollama',
    name: id,
    enabled: true,
    models: [],
    hasKey: false,
    needsKey: false,
    ...extra
  })
  const model = { id: 'm', label: 'm', capabilities: { vision: false, tools: false, reasoning: false } }

  test('picks enabled, ready providers that have no models yet', () => {
    const views = [
      view('ollama'),
      view('openai', { kind: 'openai', needsKey: true, hasKey: true }),
      view('anthropic', { kind: 'anthropic', needsKey: true, hasKey: false }),
      view('google', { kind: 'google', enabled: false, needsKey: true, hasKey: true }),
      view('lmstudio', { models: [model] })
    ]
    expect(autoRefreshTargets(views, new Map(), 1_000_000)).toEqual(['ollama', 'openai'])
  })

  test('does not retry a provider tried in the last five minutes', () => {
    const tried = new Map([['ollama', 1_000_000 - 60_000]])
    expect(autoRefreshTargets([view('ollama')], tried, 1_000_000)).toEqual([])
    expect(autoRefreshTargets([view('ollama')], tried, 1_000_000 + 5 * 60_000)).toEqual(['ollama'])
  })
})
