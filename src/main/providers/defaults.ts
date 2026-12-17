import type { ProviderConfig } from '@shared/types'

export function defaultProviders(): ProviderConfig[] {
  return [
    { id: 'anthropic', kind: 'anthropic', name: 'Anthropic', enabled: false, models: [] },
    { id: 'openai', kind: 'openai', name: 'OpenAI', enabled: false, models: [] },
    { id: 'google', kind: 'google', name: 'Google', enabled: false, models: [] },
    { id: 'openrouter', kind: 'openai-compatible', name: 'OpenRouter', baseURL: 'https://openrouter.ai/api/v1', enabled: false, models: [] },
    { id: 'ollama', kind: 'ollama', name: 'Ollama', baseURL: 'http://localhost:11434', enabled: true, models: [] },
    { id: 'lmstudio', kind: 'openai-compatible', name: 'LM Studio', baseURL: 'http://localhost:1234/v1', enabled: true, models: [] }
  ]
}
